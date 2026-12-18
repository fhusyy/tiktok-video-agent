import type {ComponentType} from 'react';
import type {LocationName} from '../../types';
import {CozyRoom} from './CozyRoom';
import {Kitchen} from './Kitchen';
import {NightRoom} from './NightRoom';
import {Office} from './Office';
import {Street} from './Street';

// Новая локация = компонент со светом и декорациями вокруг стола (верх стола y = 0) + строка здесь и в models.py
export const LOCATIONS: Record<LocationName, ComponentType> = {
  cozy_room: CozyRoom,
  night_room: NightRoom,
  office: Office,
  kitchen: Kitchen,
  street: Street,
};
