import { useQuery } from '@tanstack/react-query';
import { fetchGoals } from '../services/goals';
import { Goal } from '../types';

/** Empty until loaded, and if goals can't load, so metrics never wait for them. */
export function useGoals(): Goal[] {
  const { data } = useQuery({ queryKey: ['goals'], queryFn: fetchGoals });
  return data ?? [];
}
