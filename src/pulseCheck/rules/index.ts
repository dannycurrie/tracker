import { RuleDefinition } from '../types';
import { ahead } from './ahead';
import { milestone } from './milestone';
import { nothingYet } from './nothingYet';
import { stalled } from './stalled';

/** Highest priority first. */
export const rules: RuleDefinition[] = [stalled, nothingYet, milestone, ahead];
