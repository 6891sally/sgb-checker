// 모든 규칙 묶음. 규칙을 끄려면 해당 줄을 주석 처리하세요.
import { commonRules } from './common.js';
import { copyRules } from './copypaste.js';
import { notationRules } from './notation.js';
import { changRules } from './chang.js';
import { gyoRules } from './gyo.js';
import { haengRules } from './haeng.js';
import { expressionRules } from './expression.js';
import { classRules } from './class.js';

export const RULES = [
  ...commonRules,
  ...copyRules,
  ...notationRules,
  ...changRules,
  ...gyoRules,
  ...haengRules,
  ...expressionRules,
  ...classRules,
];

export const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));
