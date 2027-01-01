import { useQuery } from '@tanstack/react-query';
import { fetchGoals } from '../services/goals';
import { Goal } from '../types';

export function useGoals(): { goals: Goal[]; isLoading: boolean; isError: boolean } {
  const { data, isLoading, isError } = useQuery({ queryKey: ['goals'], queryFn: fetchGoals });
  return { goals: data ?? [], isLoading, isError };
}
