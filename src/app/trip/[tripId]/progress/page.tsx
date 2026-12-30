'use client';

import { PieChart } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { HeaderActionButton } from '@/components/layout';
import { useHeaderAction } from '@/hooks/use-header-action';
import { CATEGORIES, splitMethodLabel } from '@/lib/constants';
import { CategoryIcon } from '@/lib/category-icons';
import { formatKRW, cn } from '@/lib/utils';
import { useTrip } from '@/hooks/use-trips';
import { useAcceptedMembers } from '@/hooks/use-members';
import { useExpenses } from '@/hooks/use-expenses';
import { useBudgets, usePlanCostSummary } from '@/hooks/use-budgets';
import { useDays } from '@/hooks/use-plan';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';
import { Doughnut } from 'react-chartjs-2';

ChartJS.register(ArcElement, Tooltip, Legend);

// 카테고리별 색상
const CATEGORY_COLORS: Record<string, string> = {
  stay: '#6366F1',
  move: '#10B981',
  food: '#F59E0B',
  tour: '#F59E0B',
  shop: '#EF4444',
  etc: '#10B981',
};

export default function ProgressDashboardPage() {
  const params = useParams();
  const router = useRouter();
  const tripId = params.tripId as string;
  const [showTable, setShowTable] = useState(false);

  // 헤더 우측 액션: "+ 지출 추가" 버튼
  useHeaderAction(
    <HeaderActionButton
      onClick={() => router.push(`/trip/${tripId}/expense/add`)}
    >
      <Plus size={16} />
      지출 추가
    </HeaderActionButton>,
    [tripId],
  );

  // 서버 데이터
  const { data: trip } = useTrip(tripId);
  const { data: members = [] } = useAcceptedMembers(tripId);
  const { data: expenses = [] } = useExpenses(tripId);
  const { data: budgetData } = useBudgets(tripId);
  const { data: planCostSummary } = usePlanCostSummary(tripId);
  const { data: days = [] } = useDays(tripId, trip?.startDate);

  // 카테고리별 예상 지출(일정의 예상비용 합). "계획 vs 실지출"의 계획 값.
  const plannedByCategory = planCostSummary?.byCategory ?? {};

  const tripHeadcount = members.length || trip?.headcount || 1;

  // 지출 집계
  const spentByCategory: Record<string, number> = {};
  for (const e of expenses) {
    spentByCategory[e.categoryId] =
      (spentByCategory[e.categoryId] || 0) + e.amount;
  }
  const spentTotal = expenses.reduce((s, e) => s + e.amount, 0);
  const recentExpenses = [...expenses]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 4);

  function memberName(memberId: string): string {
    return members.find((m) => m.id === memberId)?.displayName || '알 수 없음';
  }

  // 예산 데이터 (모든 카테고리를 0으로 채우고 서버값 덮어쓰기)
  const budgetCategories = CATEGORIES.map((cat, i) => ({
    id: `bc-${i}`,
    tripId,
    categoryId: cat.id,
    budgetAmount: budgetData?.categoryBudgets[cat.id] ?? 0,
  }));

  const budgetTotal = budgetData?.totalBudget ?? 0;

  // 잔여 예산
  const remaining = budgetTotal - spentTotal;
  const usagePercent =
    budgetTotal > 0 ? Math.round((spentTotal / budgetTotal) * 100) : 0;

  // 일수 계산
  const totalDays = days.length;

  // 경과 일수: 오늘 기준 여행 시작일로부터 며칠 지났는지 (0~totalDays)
  // dayDiff: 시작일 대비 오늘까지의 일수 차이(0 = 여행 첫날). 음수면 아직 시작 전.
  let dayDiff = 0;
  let elapsedDays = 0;
  if (trip?.startDate && totalDays > 0) {
    const start = new Date(trip.startDate);
    const today = new Date();
    dayDiff = Math.floor(
      (today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
    );
    elapsedDays = Math.max(0, Math.min(dayDiff + 1, totalDays));
  }

  // 여행 진행 상태: 시작 전 / 진행 중 / 종료.
  // "잔여 일수" 같은 표현을 상황에 맞게 자연스럽게 바꾸는 데 쓴다.
  const tripPhase: 'before' | 'ongoing' | 'after' =
    totalDays === 0
      ? 'before'
      : dayDiff < 0
        ? 'before'
        : dayDiff >= totalDays
          ? 'after'
          : 'ongoing';
  const daysUntilStart = dayDiff < 0 ? -dayDiff : 0; // 시작까지 남은 일수
  const remainingTripDays = Math.max(0, totalDays - elapsedDays); // 진행 중 남은 일수

  // 상태에 맞는 진행 라벨 (도넛 요약/추이 헤더 공용)
  const progressLabel =
    tripPhase === 'before'
      ? totalDays > 0
        ? `${totalDays}일 여행 · 시작 ${daysUntilStart}일 전`
        : '일정 미정'
      : tripPhase === 'after'
        ? `여행 종료 · 총 ${totalDays}일`
        : `${totalDays}일 중 ${elapsedDays}일차 진행 중`;

  // dayId별 지출 합계 (날짜 지정된 지출만 집계)
  const spentByDay: Record<string, number> = {};
  for (const e of expenses) {
    if (e.dayId) spentByDay[e.dayId] = (spentByDay[e.dayId] || 0) + e.amount;
  }
  // 날짜 미지정 지출 합 (일자별 추이에는 안 잡히므로 별도 안내에 사용)
  const undatedSpent = expenses
    .filter((e) => !e.dayId)
    .reduce((s, e) => s + e.amount, 0);

  const dailyData = days.map((day, i) => ({
    dayIndex: i,
    label: `Day${i + 1}`,
    amount: spentByDay[day.id] || 0,
    isFuture: i >= elapsedDays,
  }));

  // 경고 항목
  const warnings = budgetCategories
    .map((bc) => {
      const cat = CATEGORIES.find((c) => c.id === bc.categoryId);
      const spent = spentByCategory[bc.categoryId] || 0;
      if (bc.budgetAmount === 0 && spent > 0)
        return {
          name: cat?.label || '',
          status: '초과' as const,
          spent,
          budget: bc.budgetAmount,
          pct: 999,
        };
      const pct =
        bc.budgetAmount > 0 ? Math.round((spent / bc.budgetAmount) * 100) : 0;
      if (pct >= 100)
        return {
          name: cat?.label || '',
          status: '초과' as const,
          spent,
          budget: bc.budgetAmount,
          pct,
        };
      if (pct >= 80)
        return {
          name: cat?.label || '',
          status: '임박' as const,
          spent,
          budget: bc.budgetAmount,
          pct,
        };
      return null;
    })
    .filter(Boolean) as {
    name: string;
    status: '초과' | '임박';
    spent: number;
    budget: number;
    pct: number;
  }[];

  // 도넛 차트 데이터
  const doughnutData = {
    datasets: [
      {
        data: [usagePercent, Math.max(0, 100 - usagePercent)],
        backgroundColor: ['#6366F1', '#F1F5F9'],
        borderWidth: 0,
        cutout: '75%',
      },
    ],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: true,
    plugins: { legend: { display: false }, tooltip: { enabled: false } },
  };

  // 빈 상태: 예산 미설정
  if (budgetTotal === 0 && spentTotal === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brand-tint text-brand">
          <PieChart size={24} />
        </span>
        <h2 className="text-lg font-semibold text-ink">
          예산을 설정하면 진행 현황을 볼 수 있어요
        </h2>
        <p className="mt-2 text-sm text-ink-3">
          예산을 설정하고 지출을 기록하면 실시간 사용률을 확인할 수 있습니다
        </p>
        <Link href={`/trip/${tripId}/budget`}>
          <button className="mt-6 rounded-sm bg-brand px-6 py-2.5 text-sm font-semibold text-on-brand hover:bg-brand-dark transition-colors">
            예산 설정하기
          </button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 경고 배너 */}
      {warnings.length > 0 && (
        <div className="flex items-center gap-3 rounded-sm bg-danger-soft px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-danger-text shrink-0" />
          <p className="text-sm text-ink">
            {warnings
              .filter((w) => w.status === '초과')
              .map(
                (w) =>
                  `${w.name} 예산을 초과했어요 (${formatKRW(w.spent)} / ${formatKRW(w.budget)}, ${w.pct}%)`,
              )
              .join(' · ')}
            {warnings.filter((w) => w.status === '초과').length > 0 &&
              warnings.filter((w) => w.status === '임박').length > 0 &&
              ' · '}
            {warnings
              .filter((w) => w.status === '임박')
              .map((w) => `${w.name} 예산이 ${w.pct}% 사용으로 임박 상태에요`)
              .join(' · ')}
          </p>
        </div>
      )}

      {/* 상단 핵심 지표 3개 */}
      <div className="grid grid-cols-3 gap-4">
        <div className="min-w-0 rounded-md border border-surface-line bg-surface-card p-4 sm:p-5">
          <p className="text-xs text-ink-3 font-medium">전체 예산</p>
          <p className="mt-1.5 truncate text-lg font-bold text-ink tabular-nums sm:text-2xl">
            {formatKRW(budgetTotal)}
          </p>
        </div>
        <div className="min-w-0 rounded-md border border-surface-line bg-surface-card p-4 sm:p-5">
          <p className="text-xs text-ink-3 font-medium">누적 실지출</p>
          <p className="mt-1.5 truncate text-lg font-bold text-brand tabular-nums sm:text-2xl">
            {formatKRW(spentTotal)}
          </p>
        </div>
        <div className="min-w-0 rounded-md border border-surface-line bg-surface-card p-4 sm:p-5">
          <p className="text-xs text-ink-3 font-medium">남은 예산</p>
          <p
            className={cn(
              'mt-1.5 truncate text-lg font-bold tabular-nums sm:text-2xl',
              remaining >= 0 ? 'text-ok-text' : 'text-danger-text',
            )}
          >
            {remaining >= 0
              ? formatKRW(remaining)
              : `-${formatKRW(Math.abs(remaining))}`}
          </p>
        </div>
      </div>

      {/* 전체 예산 사용률 + 카테고리별 차트 */}
      <div className="grid gap-5 lg:grid-cols-[1fr_2fr]">
        {/* 좌: 전체 예산 사용률 도넛 */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-ink">전체 예산 사용률</h3>
            <button
              onClick={() => setShowTable(!showTable)}
              className="rounded-sm border border-surface-line px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:bg-surface-bg-alt transition-colors"
            >
              {showTable ? '차트 보기' : '표로 보기'}
            </button>
          </div>

          {showTable ? (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2 text-[11px] text-ink-3 font-medium border-b border-surface-line pb-2">
                <span>항목</span>
                <span className="text-right">금액</span>
                <span className="text-right">비율</span>
              </div>
              <div className="grid grid-cols-3 gap-2 py-1">
                <span className="text-sm text-ink">실지출</span>
                <span className="text-right text-sm font-medium text-ink">
                  {formatKRW(spentTotal)}
                </span>
                <span className="text-right text-sm text-ink-2">
                  {usagePercent}%
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 py-1">
                <span className="text-sm text-ink">잔여</span>
                <span className="text-right text-sm font-medium text-ink">
                  {formatKRW(Math.max(0, remaining))}
                </span>
                <span className="text-right text-sm text-ink-2">
                  {Math.max(0, 100 - usagePercent)}%
                </span>
              </div>
            </div>
          ) : (
            <div className="relative mx-auto w-44 h-44">
              <Doughnut data={doughnutData} options={doughnutOptions} />
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-3xl font-bold text-ink">
                  {usagePercent}%
                </span>
                <span className="text-xs text-ink-3 mt-0.5">
                  {formatKRW(spentTotal)}
                </span>
              </div>
            </div>
          )}

          {/* 요약 정보 */}
          <div className="mt-5 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-ink-3">예산 경고</span>
              <div className="flex gap-1.5">
                {warnings
                  .filter((w) => w.status === '초과')
                  .map((w) => (
                    <Badge key={w.name} variant="danger">
                      {w.name} 초과
                    </Badge>
                  ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-3">임박 카테고리</span>
              <div className="flex gap-1.5">
                {warnings
                  .filter((w) => w.status === '임박')
                  .map((w) => (
                    <Badge key={w.name} variant="warn">
                      {w.name} {w.pct}%
                    </Badge>
                  ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-3">
                {tripPhase === 'before'
                  ? '여행 시작'
                  : tripPhase === 'after'
                    ? '여행 기간'
                    : '남은 일수'}
              </span>
              <span className="font-semibold text-ink">
                {tripPhase === 'before'
                  ? totalDays > 0
                    ? `${daysUntilStart}일 전`
                    : '미정'
                  : tripPhase === 'after'
                    ? `총 ${totalDays}일`
                    : `${remainingTripDays}일 남음`}
              </span>
            </div>
          </div>
        </Card>

        {/* 우: 카테고리별 계획 vs 실지출 */}
        <Card>
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-sm font-bold text-ink">
              카테고리별 계획 vs 실지출
            </h3>
            <p className="text-[11px] text-ink-3">
              막대를 누르면 해당 카테고리의 지출 내역으로 이동해요.
            </p>
          </div>

          {/* 범례 */}
          <div className="flex items-center gap-4 mb-4 text-[11px] text-ink-3">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-brand" /> 실지출
            </span>
          </div>

          {/* 카테고리 막대 리스트 */}
          <div className="space-y-4">
            {budgetCategories.map((bc) => {
              const cat = CATEGORIES.find((c) => c.id === bc.categoryId);
              const spent = spentByCategory[bc.categoryId] || 0;
              // 계획 = 예상 지출(일정 기반). 실지출을 이 계획과 비교한다.
              const planned = plannedByCategory[bc.categoryId] || 0;
              // 계획(예상 지출)이 없으면 비율 계산이 무의미 → 퍼센트 대신 별도 표기.
              const noPlan = planned <= 0;
              const pct = noPlan ? 0 : Math.round((spent / planned) * 100);
              const isOver = !noPlan && pct >= 100;
              const isWarn = !noPlan && pct >= 80 && pct < 100;

              const barColor = isOver
                ? 'bg-red-500'
                : isWarn
                  ? 'bg-amber-400'
                  : 'bg-emerald-500';

              return (
                <Link
                  key={bc.id}
                  href={`/trip/${tripId}/expense?category=${bc.categoryId}`}
                  className="block group"
                  aria-label={`${cat?.label} 실지출 ${formatKRW(spent)} / 계획(예상 지출) ${formatKRW(planned)} ${noPlan ? '계획 미설정' : isOver ? '초과' : isWarn ? '임박' : '정상'}`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            CATEGORY_COLORS[bc.categoryId] || '#6366F1',
                        }}
                      />
                      <span className="text-sm font-medium text-ink group-hover:text-brand transition-colors">
                        {cat?.label}
                      </span>
                      {isOver && <Badge variant="danger">초과</Badge>}
                      {isWarn && <Badge variant="warn">임박</Badge>}
                    </div>
                    <span className="text-xs text-ink-3">
                      {noPlan
                        ? spent > 0
                          ? `${formatKRW(spent)} · 계획 없음`
                          : '계획·지출 없음'
                        : `${formatKRW(spent)} / ${formatKRW(planned)} · ${pct}%`}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-pill bg-surface-bg-alt overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-pill transition-all duration-300',
                        // 계획 없이 지출만 있으면 회색으로 채워 '기준 없음'을 표현
                        noPlan ? 'bg-ink-3/40' : barColor,
                      )}
                      style={{
                        width: noPlan
                          ? spent > 0
                            ? '100%'
                            : '0%'
                          : `${Math.min(pct, 100)}%`,
                      }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </Card>
      </div>

      {/* 하단 2컬럼: 일자별 추이 + 최근 지출 */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* 일자별 지출 추이 */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-ink">일자별 지출 추이</h3>
            <span className="text-xs text-ink-3">
              {undatedSpent > 0
                ? `날짜 미지정 ${formatKRW(undatedSpent)}`
                : progressLabel}
            </span>
          </div>
          {dailyData.some((d) => d.amount > 0) ? (
            <div className="flex items-end justify-between gap-2 px-2 pt-6 pb-2">
              {dailyData.map((d, i) => {
                const maxAmount = Math.max(...dailyData.map((dd) => dd.amount));
                const hasSpent = d.amount > 0;
                const barHeight =
                  maxAmount > 0 && hasSpent
                    ? Math.max(20, (d.amount / maxAmount) * 120)
                    : 24;
                const isToday = i === elapsedDays - 1;
                // 지출이 없는 미래 날짜만 "예정"으로 흐리게. 지출이 있으면
                // 미래여도 금액을 그대로 보여준다(계획 단계 선지출 대비).
                const isFuture = d.isFuture && !hasSpent;

                return (
                  <div key={i} className="flex flex-col items-center flex-1">
                    <span
                      className={cn(
                        'text-[11px] font-semibold mb-1.5',
                        isFuture
                          ? 'text-ink-3'
                          : isToday
                            ? 'text-brand'
                            : 'text-ink',
                      )}
                    >
                      {hasSpent
                        ? formatKRW(d.amount)
                        : isFuture
                          ? '예정'
                          : '₩0'}
                    </span>
                    <div
                      className={cn(
                        'w-8 rounded-[2px] transition-all',
                        isFuture
                          ? 'bg-surface-bg-alt border border-dashed border-surface-line-strong'
                          : isToday
                            ? 'bg-brand'
                            : 'bg-brand/60',
                      )}
                      style={{ height: isFuture ? 24 : barHeight }}
                    />
                    <span
                      className={cn(
                        'text-[11px] mt-2',
                        isToday
                          ? 'text-brand font-bold'
                          : 'text-ink-3 font-medium',
                      )}
                    >
                      {d.label}
                    </span>
                    {isToday && (
                      <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-brand" />
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center justify-center h-32 text-sm text-ink-3">
              지출 기록이 쌓이면 일자별 추이가 표시됩니다
            </div>
          )}
        </Card>

        {/* 최근 지출 */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-ink">최근 지출</h3>
            <Link
              href={`/trip/${tripId}/expense`}
              className="text-xs text-ink-3 hover:text-brand transition-colors"
            >
              전체보기
            </Link>
          </div>
          {recentExpenses.length > 0 ? (
            <div className="space-y-4">
              {recentExpenses.map((exp) => {
                const cat = CATEGORIES.find((c) => c.id === exp.categoryId);
                const paidByName = memberName(exp.paidByMemberId);
                return (
                  <div key={exp.id} className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-full shrink-0"
                      style={{
                        backgroundColor: CATEGORY_COLORS[exp.categoryId] + '20',
                        color: CATEGORY_COLORS[exp.categoryId] || '#6366F1',
                      }}
                    >
                      <CategoryIcon id={exp.categoryId} size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-ink truncate">
                        {exp.description}
                      </p>
                      <p className="text-xs text-ink-3">
                        {cat?.label} · {paidByName} 결제 ·{' '}
                        {exp.splitMethod === 'none'
                          ? '개인'
                          : `${members.length}명 ${splitMethodLabel(exp.splitMethod)}`}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-brand">
                        {formatKRW(exp.amount)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-8 text-center text-sm text-ink-3">
              아직 기록된 지출이 없어요
            </div>
          )}
        </Card>
      </div>

      {/* 정산 섹션 */}
      <Card>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-base font-bold text-ink">정산</h3>
          <span className="text-xs text-ink-3">
            미정산{' '}
            <span className="font-semibold text-ink">
              {formatKRW(spentTotal)}
            </span>
          </span>
        </div>
        <p className="text-sm text-ink-3 mb-4">
          지출 {expenses.length}건 · 멤버 {members.length || tripHeadcount}명
          기준 분담이 계산돼 있어요.
        </p>
        <Link href={`/trip/${tripId}/settlement`} className="block">
          <button className="w-full h-12 rounded-sm bg-brand text-base font-semibold text-on-brand hover:bg-brand-dark transition-colors">
            정산하기
          </button>
        </Link>
      </Card>
    </div>
  );
}
