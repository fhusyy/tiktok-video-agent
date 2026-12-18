import type {ComponentType} from 'react';
import type {LocationName} from '../../types';
import {Kitchen} from './Kitchen';
import {NightRoom} from './NightRoom';
import {Office} from './Office';
import {Street} from './Street';

// Новая локация = компонент со светом и декорациями вокруг стола (верх стола y = 0) + строка здесь и в models.py
export const LOCATIONS: Record<LocationName, ComponentType> = {
  night_room: NightRoom,
  office: Office,
  kitchen: Kitchen,
  street: Street,
};
