import type {SetName} from '../types';
import {bedroom, kitchen} from './home';
import type {SetDef} from './kit';
import {burst, cafe, classroom, office, shop, street} from './town';

export const SETS: Record<SetName, SetDef> = {bedroom, kitchen, street, shop, cafe, classroom, office, burst};
