'use client';

import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTrip } from '@/hooks/use-trips';
import { ApiError } from '@/lib/api/client';
import { toast } from '@/stores/toast-store';

/**
 * 여행 페이지 접근 가드.
 *
 * 백엔드는 '수락(accepted)한 멤버'만 여행 데이터를 주고 나머지는 403/404를 준다.
 * 초대 대기/거절/비멤버 계정이 URL로 들어오거나, 로그아웃 후 다른 계정으로
 * 로그인해 같은 주소에 머무는 경우에 여행 화면을 보여주지 않고 홈으로 보낸다.
 *
 * 여행 조회가 성공하기 전에는 하위 화면(및 그 API 호출)을 렌더링하지 않는다.
 */
export function TripAccessGate({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const router = useRouter();
  const tripId = params.tripId as string;
  const { data: trip, error } = useTrip(tripId);

  const denied =
    error instanceof ApiError && (error.status === 403 || error.status === 404);

  useEffect(() => {
    if (!denied) return;
    toast.error('이 여행에 접근할 수 없어요. 초대를 수락했는지 확인해 주세요.');
    router.replace('/home');
  }, [denied, router]);

  if (denied || !trip) return null;
  return <>{children}</>;
}
