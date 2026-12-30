import { useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useNotifications } from '@/hooks/use-notifications';
import { toast } from '@/stores/toast-store';

/**
 * 이미 본(토스트 대상에서 제외할) 알림 id 기록.
 * 레이아웃(홈 ↔ 여행)이 바뀌어 Topbar가 다시 마운트돼도 유지되도록 모듈 단위로 둔다.
 * 사용자가 바뀌면(로그아웃 후 다른 계정 로그인) 기준선을 다시 잡는다.
 */
let tracker: { userId: string; seen: Set<string> } | null = null;

/**
 * 새 알림이 도착하면 토스트로 알려준다.
 *
 * - 처음 불러온 목록은 '기준선'으로만 기록하고 토스트를 띄우지 않는다
 *   (접속할 때마다 예전 안읽은 알림이 한꺼번에 뜨는 것을 방지).
 * - 이후 폴링/갱신에서 새로 보이는 안읽은 알림만 토스트로 띄운다.
 */
export function useNewNotificationToast() {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const { data } = useNotifications();

  useEffect(() => {
    if (!userId || !data) return;

    if (!tracker || tracker.userId !== userId) {
      tracker = { userId, seen: new Set(data.map((n) => n.id)) };
      return;
    }

    const fresh = data.filter((n) => !tracker!.seen.has(n.id));
    if (fresh.length === 0) return;
    fresh.forEach((n) => tracker!.seen.add(n.id));

    const unread = fresh.filter((n) => !n.isRead);
    if (unread.length === 0) return;

    const first = unread[0];
    const extra = unread.length > 1 ? ` 외 ${unread.length - 1}건` : '';
    const message = `${first.title}${extra}`;
    if (first.level === 'critical') toast.error(message, 5000);
    else toast.info(message, 5000);
  }, [data, userId]);
}
