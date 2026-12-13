import { queryClient } from '@/api/queryClient';
import { queryKeys } from '@/api/queryKeys';

export async function invalidateLetters(childId: string, letterId?: string) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.letters(childId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.storage }),
    letterId ? queryClient.invalidateQueries({ queryKey: queryKeys.letter(letterId) }) : Promise.resolve(),
  ]);
}
