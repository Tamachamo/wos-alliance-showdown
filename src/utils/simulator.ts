import {
  BattleLogEntry,
  BoardData,
  LANE_IDS,
  LaneId,
  LaneSimResult,
  MAX_UNITS_PER_LANE,
  OverallSimResult,
  SideLanes,
  SortMode,
  Unit,
} from '../types';

interface ActiveFighter {
  name: string;
  currentPower: number;
  streak: number;
}

const MAX_CONSECUTIVE_WINS = 2;

/**
 * 1レーンの戦闘をシミュレートする
 * - sortMode='asc': ゲーム準拠の総力昇順出撃
 * - sortMode='manual': 登録順出撃
 * - 1部隊につき最大2連勝で疲労退場
 * - 残存戦力: ランチェスター二乗則ベース sqrt(W^2 - L^2)
 */
export function simulateLane(
  laneId: LaneId,
  allyUnits: Unit[],
  enemyUnits: Unit[],
  enemyMultiplier: number,
  sortMode: SortMode
): LaneSimResult {
  const allyTotalPowerM = allyUnits.reduce((acc, u) => acc + u.powerM, 0);
  const enemyTotalPowerM = enemyUnits.reduce((acc, u) => acc + u.powerM, 0);
  const enemyEffectivePowerM = enemyTotalPowerM * enemyMultiplier;

  const orderedAlly =
    sortMode === 'asc'
      ? [...allyUnits].sort((a, b) => a.powerM - b.powerM)
      : [...allyUnits];
  const orderedEnemy =
    sortMode === 'asc'
      ? [...enemyUnits].sort((a, b) => a.powerM - b.powerM)
      : [...enemyUnits];

  const allyQueue: ActiveFighter[] = orderedAlly.map((u, idx) => ({
    name: u.name || `味方#${idx + 1}`,
    currentPower: u.powerM,
    streak: 0,
  }));

  const enemyQueue: ActiveFighter[] = orderedEnemy.map((u, idx) => ({
    name: u.name || `相手#${idx + 1}`,
    currentPower: u.powerM * enemyMultiplier,
    streak: 0,
  }));

  const logs: BattleLogEntry[] = [];
  let allyIdx = 0;
  let enemyIdx = 0;
  let round = 0;
  let lastBattleWinner: 'ally' | 'enemy' | 'draw' = 'draw';

  while (allyIdx < allyQueue.length && enemyIdx < enemyQueue.length) {
    round += 1;
    const ally = allyQueue[allyIdx];
    const enemy = enemyQueue[enemyIdx];

    const aBefore = ally.currentPower;
    const eBefore = enemy.currentPower;

    let winner: 'ally' | 'enemy' | 'draw';
    let aAfter = 0;
    let eAfter = 0;
    let aStreakAfter = ally.streak;
    let eStreakAfter = enemy.streak;
    let aRetired = false;
    let eRetired = false;

    if (Math.abs(aBefore - eBefore) < 1e-6) {
      // 同値は相打ちで両方退場
      winner = 'draw';
      allyIdx += 1;
      enemyIdx += 1;
    } else if (aBefore > eBefore) {
      winner = 'ally';
      aAfter = Math.max(0.01, Math.sqrt(Math.max(0, aBefore * aBefore - eBefore * eBefore)));
      aStreakAfter = ally.streak + 1;
      ally.currentPower = aAfter;
      ally.streak = aStreakAfter;
      enemyIdx += 1;

      if (ally.streak >= MAX_CONSECUTIVE_WINS) {
        aRetired = true;
        allyIdx += 1;
      }
    } else {
      winner = 'enemy';
      eAfter = Math.max(0.01, Math.sqrt(Math.max(0, eBefore * eBefore - aBefore * aBefore)));
      eStreakAfter = enemy.streak + 1;
      enemy.currentPower = eAfter;
      enemy.streak = eStreakAfter;
      allyIdx += 1;

      if (enemy.streak >= MAX_CONSECUTIVE_WINS) {
        eRetired = true;
        enemyIdx += 1;
      }
    }

    lastBattleWinner = winner;
    logs.push({
      round,
      allyName: ally.name,
      allyPowerBefore: aBefore,
      allyPowerAfter: aAfter,
      allyStreakAfter: aStreakAfter,
      allyRetiredByStreak: aRetired,
      enemyName: enemy.name,
      enemyPowerBefore: eBefore,
      enemyPowerAfter: eAfter,
      enemyStreakAfter: eStreakAfter,
      enemyRetiredByStreak: eRetired,
      winner,
    });
  }

  const allyRemainingList = allyQueue.slice(allyIdx);
  const enemyRemainingList = enemyQueue.slice(enemyIdx);

  const allyRemainingUnits = allyRemainingList.length;
  const enemyRemainingUnits = enemyRemainingList.length;
  const allyRemainingPowerM = allyRemainingList.reduce((acc, f) => acc + f.currentPower, 0);
  const enemyRemainingPowerM = enemyRemainingList.reduce((acc, f) => acc + f.currentPower, 0);

  let laneWinner: 'ally' | 'enemy' | 'draw';
  if (allyRemainingUnits > 0 && enemyRemainingUnits === 0) {
    laneWinner = 'ally';
  } else if (enemyRemainingUnits > 0 && allyRemainingUnits === 0) {
    laneWinner = 'enemy';
  } else if (allyUnits.length === 0 && enemyUnits.length === 0) {
    laneWinner = 'draw';
  } else {
    // 両方のキューが空になった場合（最後の戦闘で勝者が2連勝退場した場合など）
    laneWinner = lastBattleWinner;
  }

  return {
    laneId,
    winner: laneWinner,
    allyTotalPowerM,
    enemyTotalPowerM,
    enemyEffectivePowerM,
    allyRemainingUnits,
    enemyRemainingUnits,
    allyRemainingPowerM,
    enemyRemainingPowerM,
    logs,
  };
}

/**
 * 3レーン全体のシミュレーションを実行
 */
export function simulateBoard(board: BoardData): OverallSimResult {
  const lanes = {
    left: simulateLane('left', board.ally.left, board.enemy.left, board.enemyMultiplier, board.sortMode),
    center: simulateLane('center', board.ally.center, board.enemy.center, board.enemyMultiplier, board.sortMode),
    right: simulateLane('right', board.ally.right, board.enemy.right, board.enemyMultiplier, board.sortMode),
  };

  let allyWins = 0;
  let enemyWins = 0;
  let draws = 0;

  for (const id of LANE_IDS) {
    if (lanes[id].winner === 'ally') allyWins += 1;
    else if (lanes[id].winner === 'enemy') enemyWins += 1;
    else draws += 1;
  }

  let overallWinner: 'ally' | 'enemy' | 'draw' = 'draw';
  if (allyWins > enemyWins) overallWinner = 'ally';
  else if (enemyWins > allyWins) overallWinner = 'enemy';

  const allyGrandTotalM =
    lanes.left.allyTotalPowerM + lanes.center.allyTotalPowerM + lanes.right.allyTotalPowerM;
  const enemyGrandTotalM =
    lanes.left.enemyTotalPowerM + lanes.center.enemyTotalPowerM + lanes.right.enemyTotalPowerM;
  const enemyEffectiveGrandTotalM = enemyGrandTotalM * board.enemyMultiplier;

  const allyTotalUnits =
    board.ally.left.length + board.ally.center.length + board.ally.right.length;
  const enemyTotalUnits =
    board.enemy.left.length + board.enemy.center.length + board.enemy.right.length;

  return {
    lanes,
    allyWins,
    enemyWins,
    draws,
    overallWinner,
    allyGrandTotalM,
    enemyGrandTotalM,
    enemyEffectiveGrandTotalM,
    allyTotalUnits,
    enemyTotalUnits,
  };
}

/**
 * 最適化用の評価スコア計算（大きいほど良い配置）
 * 1. 2勝以上確定を最優先、次に3勝
 * 2. 勝利レーン数 > 引き分け数
 * 3. 残存味方戦力の余裕と残存部隊数
 */
function scoreAllocation(
  allyLanes: SideLanes,
  enemyLanes: SideLanes,
  enemyMultiplier: number,
  sortMode: SortMode
): number {
  const sim = simulateBoard({
    ally: allyLanes,
    enemy: enemyLanes,
    enemyMultiplier,
    sortMode,
  });

  const winBonus = sim.allyWins >= 2 ? 5_000_000_000 : 0;
  const laneWinsScore = sim.allyWins * 1_000_000_000 + sim.draws * 150_000_000;

  let remainScore = 0;
  for (const id of LANE_IDS) {
    const r = sim.lanes[id];
    if (r.winner === 'ally') {
      remainScore += r.allyRemainingPowerM * 100 + r.allyRemainingUnits * 2000;
    } else if (r.winner === 'enemy') {
      remainScore -= r.enemyRemainingPowerM * 25;
    }
  }

  return winBonus + laneWinsScore + remainScore;
}

function cloneLanes(lanes: SideLanes): SideLanes {
  return {
    left: [...lanes.left],
    center: [...lanes.center],
    right: [...lanes.right],
  };
}

/**
 * 味方部隊の自動最適配置アルゴリズム
 * 複数の戦術初期解（3レーン均等・各1レーン捨て2レーン集中・敵戦力比例）から
 * 局所探索（移動＆スワップ）を行い、最も勝率・残存戦力の高い3レーン配置を返す。
 */
export function optimizeAllyDeployment(board: BoardData): SideLanes {
  const allUnits = [
    ...board.ally.left,
    ...board.ally.center,
    ...board.ally.right,
  ];

  if (allUnits.length === 0) {
    return cloneLanes(board.ally);
  }

  const sortedDesc = [...allUnits].sort((a, b) => b.powerM - a.powerM);
  const candidates: SideLanes[] = [];

  // 候補1: 現在の配置
  candidates.push(cloneLanes(board.ally));

  // 候補2: 3レーン スネーク均等配分
  {
    const lanes: SideLanes = { left: [], center: [], right: [] };
    const order: LaneId[] = ['left', 'center', 'right', 'right', 'center', 'left'];
    sortedDesc.forEach((u, i) => {
      const target = order[i % order.length];
      if (lanes[target].length < MAX_UNITS_PER_LANE) {
        lanes[target].push(u);
      } else {
        const fallback = LANE_IDS.find((id) => lanes[id].length < MAX_UNITS_PER_LANE);
        if (fallback) lanes[fallback].push(u);
      }
    });
    candidates.push(lanes);
  }

  // 候補3〜5: 各1レーンを捨てて残り2レーンに集中投下（同盟争覇戦の基本定石）
  for (const dropLane of LANE_IDS) {
    const focusLanes = LANE_IDS.filter((id) => id !== dropLane);
    // 敵戦力が多い方のフォーカスレーンを少し厚めにするため、敵合計でソート
    const enemyPowerOf = (id: LaneId) =>
      board.enemy[id].reduce((sum, u) => sum + u.powerM, 0);
    focusLanes.sort((a, b) => enemyPowerOf(b) - enemyPowerOf(a));

    const lanes: SideLanes = { left: [], center: [], right: [] };
    const sumOf = (id: LaneId) => lanes[id].reduce((s, u) => s + u.powerM, 0);

    for (const u of sortedDesc) {
      const targetA = focusLanes[0];
      const targetB = focusLanes[1];
      const canA = lanes[targetA].length < MAX_UNITS_PER_LANE;
      const canB = lanes[targetB].length < MAX_UNITS_PER_LANE;

      if (canA && canB) {
        // 敵戦力に対する不足比率が大きい方に配置
        const ratioA = (sumOf(targetA) + 1) / (enemyPowerOf(targetA) + 1);
        const ratioB = (sumOf(targetB) + 1) / (enemyPowerOf(targetB) + 1);
        lanes[ratioA <= ratioB ? targetA : targetB].push(u);
      } else if (canA) {
        lanes[targetA].push(u);
      } else if (canB) {
        lanes[targetB].push(u);
      } else {
        lanes[dropLane].push(u);
      }
    }
    candidates.push(lanes);
  }

  // 候補6: 敵戦力比に応じた3レーン全勝狙い配分
  {
    const lanes: SideLanes = { left: [], center: [], right: [] };
    const enemyPowerOf = (id: LaneId) =>
      board.enemy[id].reduce((sum, u) => sum + u.powerM, 0);
    const sumOf = (id: LaneId) => lanes[id].reduce((s, u) => s + u.powerM, 0);

    for (const u of sortedDesc) {
      const available = LANE_IDS.filter((id) => lanes[id].length < MAX_UNITS_PER_LANE);
      available.sort((a, b) => {
        const ra = (sumOf(a) + 1) / (enemyPowerOf(a) + 1);
        const rb = (sumOf(b) + 1) / (enemyPowerOf(b) + 1);
        return ra - rb;
      });
      lanes[available[0]].push(u);
    }
    candidates.push(lanes);
  }

  // 各候補から局所探索（1部隊移動 & 2部隊スワップ）でスコアを磨き上げる
  let bestLanes = candidates[0];
  let bestScore = scoreAllocation(
    bestLanes,
    board.enemy,
    board.enemyMultiplier,
    board.sortMode
  );

  for (const init of candidates) {
    let current = cloneLanes(init);
    let currentScore = scoreAllocation(
      current,
      board.enemy,
      board.enemyMultiplier,
      board.sortMode
    );

    let improved = true;
    let iterations = 0;
    const MAX_ITER = 25;

    while (improved && iterations < MAX_ITER) {
      improved = false;
      iterations += 1;

      // 1) 単一部隊のレーン移動
      for (const fromId of LANE_IDS) {
        for (let i = 0; i < current[fromId].length; i++) {
          for (const toId of LANE_IDS) {
            if (fromId === toId) continue;
            if (current[toId].length >= MAX_UNITS_PER_LANE) continue;

            const unit = current[fromId][i];
            current[fromId].splice(i, 1);
            current[toId].push(unit);

            const nextScore = scoreAllocation(
              current,
              board.enemy,
              board.enemyMultiplier,
              board.sortMode
            );
            if (nextScore > currentScore + 1e-3) {
              currentScore = nextScore;
              improved = true;
              break;
            } else {
              // 元に戻す
              current[toId].pop();
              current[fromId].splice(i, 0, unit);
            }
          }
          if (improved) break;
        }
        if (improved) break;
      }

      if (improved) continue;

      // 2) 異レーン間の2部隊スワップ
      for (let aIdx = 0; aIdx < LANE_IDS.length; aIdx++) {
        for (let bIdx = aIdx + 1; bIdx < LANE_IDS.length; bIdx++) {
          const laneA = LANE_IDS[aIdx];
          const laneB = LANE_IDS[bIdx];

          for (let i = 0; i < current[laneA].length; i++) {
            for (let j = 0; j < current[laneB].length; j++) {
              const uA = current[laneA][i];
              const uB = current[laneB][j];
              if (Math.abs(uA.powerM - uB.powerM) < 1e-6) continue;

              current[laneA][i] = uB;
              current[laneB][j] = uA;

              const nextScore = scoreAllocation(
                current,
                board.enemy,
                board.enemyMultiplier,
                board.sortMode
              );
              if (nextScore > currentScore + 1e-3) {
                currentScore = nextScore;
                improved = true;
                break;
              } else {
                current[laneA][i] = uA;
                current[laneB][j] = uB;
              }
            }
            if (improved) break;
          }
          if (improved) break;
        }
        if (improved) break;
      }
    }

    if (currentScore > bestScore) {
      bestScore = currentScore;
      bestLanes = current;
    }
  }

  // 各レーンを見やすいように総力昇順（出撃順）に整列して返す
  return {
    left: [...bestLanes.left].sort((a, b) => a.powerM - b.powerM),
    center: [...bestLanes.center].sort((a, b) => a.powerM - b.powerM),
    right: [...bestLanes.right].sort((a, b) => a.powerM - b.powerM),
  };
}
