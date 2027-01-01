import { RuleDefinition } from '../types';
import { ahead } from './ahead';
import { nothingYet } from './nothingYet';
import { stalled } from './stalled';

/** Highest priority first. */
export const rules: RuleDefinition[] = [stalled, nothingYet, ahead];
