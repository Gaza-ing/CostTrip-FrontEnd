import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchMembers,
  addVirtualMember,
  updateMemberRole,
  removeMember,
  createInvite,
  acceptInvite,
  previewInvite,
  inviteByEmail,
  respondMembershipInvite,
} from '@/lib/api/members';

/** 여행 멤버 목록 조회 */
export function useMembers(tripId: string) {
  return useQuery({
    queryKey: ['members', tripId],
    queryFn: () => fetchMembers(tripId),
    enabled: !!tripId,
  });
}

/**
 * 합류(accepted)한 멤버만 조회.
 * 초대 대기(invited)/거절(declined) 멤버는 지출·정산·예산 등의 인원에서 제외한다.
 * useMembers와 같은 캐시를 공유하고 select로만 거른다.
 * (초대 대기 목록이 필요한 멤버 화면은 useMembers를 그대로 쓴다.)
 */
export function useAcceptedMembers(tripId: string) {
  return useQuery({
    queryKey: ['members', tripId],
    queryFn: () => fetchMembers(tripId),
    enabled: !!tripId,
    select: (all) => all.filter((m) => m.inviteStatus === 'accepted'),
  });
}

/** 가상 멤버 추가 */
export function useAddVirtualMember(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { displayName: string; role?: 'editor' | 'viewer' }) =>
      addVirtualMember(tripId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', tripId] });
    },
  });
}

/** 멤버 역할 변경 */
export function useUpdateMemberRole(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      memberId,
      role,
    }: {
      memberId: string;
      role: 'owner' | 'editor' | 'viewer';
    }) => updateMemberRole(tripId, memberId, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', tripId] });
    },
  });
}

/** 멤버 제거 */
export function useRemoveMember(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => removeMember(tripId, memberId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', tripId] });
    },
  });
}

/** 초대 링크/코드 생성 */
export function useCreateInvite(tripId: string) {
  return useMutation({
    mutationFn: (input?: {
      defaultRole?: 'editor' | 'viewer';
      maxUses?: number | null;
    }) => createInvite(tripId, input),
  });
}

/** 초대 미리보기 (수락 전 여행 정보 조회) */
export function useInvitePreview(input: { token?: string; code?: string }) {
  const key = input.token ?? input.code ?? '';
  return useQuery({
    queryKey: ['invite-preview', key],
    queryFn: () => previewInvite(input),
    enabled: !!key,
    retry: false, // 만료/무효 초대는 재시도하지 않음
  });
}

/** 초대 수락 */
export function useAcceptInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { token?: string; code?: string }) =>
      acceptInvite(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
    },
  });
}

/** 이메일로 멤버 초대 */
export function useInviteByEmail(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; role?: 'editor' | 'viewer' }) =>
      inviteByEmail(tripId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members', tripId] });
    },
  });
}

/** 초대 알림에 응답(수락/거절) */
export function useRespondMembershipInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      tripId,
      action,
    }: {
      tripId: string;
      action: 'accept' | 'decline';
    }) => respondMembershipInvite(tripId, action),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
