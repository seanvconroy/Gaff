import {
  ArrowUpDown,
  Bike,
  CarFront,
  Cigarette,
  DoorOpen,
  Fence,
  PawPrint,
  Trees,
  Utensils,
  WashingMachine,
  Wifi,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import type { facilityLabels } from '@/domain/lettings/facilities';

export const facilityIcons = {
  parking: CarFront,
  bikeStorage: Bike,
  broadband: Wifi,
  lift: ArrowUpDown,
  washing_machine: WashingMachine,
  dryer: Wind,
  dishwasher: Utensils,
  stepFree: DoorOpen,
  gardenPatio: Trees,
  balcony: Fence,
  pets: PawPrint,
  smoking: Cigarette,
} satisfies Record<keyof typeof facilityLabels, LucideIcon>;
