'use client';

import {
  Apple, Archive, Baby, Banknote, Bed, Bike, Book, Briefcase, Building2, Bus, Calculator, Camera, Car, Cat, Church,
  CircleDollarSign, CircleHelp, CircleParking, Coffee, Coins, CreditCard, Crown, Dices, Dog, Dumbbell, Factory, Film, Fish,
  Flag, Flower2, Fuel, Gamepad2, Gem, Gift, GraduationCap, Hammer, HandCoins, Handshake, Heart, HeartPulse, House, Laptop,
  Lamp, Landmark, Leaf, Lock, type LucideIcon, Mail, Medal, Music, Package, Palette, PartyPopper, PawPrint, Pencil,
  Percent, Pill, Pizza, Plane, Plug, PiggyBank, Receipt, Rocket, Salad, Scale, Scissors, Ship, Shield, Shirt, ShoppingBag,
  ShoppingCart, Siren, Smartphone, Sofa, Sparkles, Star, Stethoscope, Store, Sun, Tag, Target, Ticket, TrainFront,
  TreePalm, TrendingDown, TrendingUp, Trophy, Truck, Tv, TriangleAlert, Umbrella, Users, Utensils, Wallet, Wifi, Wine,
  Wrench, Zap, ArrowLeftRight, Key,
} from 'lucide-react';

/**
 * Icons are stored by key (never as emoji). Keys that are unknown (e.g. data created before icons were
 * introduced) fall back to a neutral icon instead of breaking.
 */
export const ICONS: Record<string, LucideIcon> = {
  wallet: Wallet, banknote: Banknote, landmark: Landmark, 'credit-card': CreditCard, 'piggy-bank': PiggyBank,
  gift: Gift, shield: Shield, 'trending-up': TrendingUp, 'trending-down': TrendingDown, 'hand-coins': HandCoins,
  house: House, 'triangle-alert': TriangleAlert, package: Package, coins: Coins, 'dollar': CircleDollarSign,
  utensils: Utensils, coffee: Coffee, pizza: Pizza, salad: Salad, wine: Wine, apple: Apple,
  'shopping-cart': ShoppingCart, 'shopping-bag': ShoppingBag, shirt: Shirt, pill: Pill, plug: Plug, dices: Dices,
  sparkles: Sparkles, gem: Gem, baby: Baby, 'paw-print': PawPrint, pencil: Pencil, sofa: Sofa, flower: Flower2, lamp: Lamp, bed: Bed,
  zap: Zap, hammer: Hammer, wrench: Wrench, key: Key, bus: Bus, 'train-front': TrainFront, plane: Plane, car: Car, fuel: Fuel,
  'circle-parking': CircleParking, bike: Bike, ship: Ship, truck: Truck, briefcase: Briefcase, dumbbell: Dumbbell, book: Book,
  heart: Heart, 'heart-pulse': HeartPulse, ticket: Ticket, 'graduation-cap': GraduationCap, stethoscope: Stethoscope,
  palette: Palette, 'tree-palm': TreePalm, 'party-popper': PartyPopper, tv: Tv, film: Film, music: Music, camera: Camera,
  wifi: Wifi, smartphone: Smartphone, mail: Mail, gamepad: Gamepad2, laptop: Laptop, receipt: Receipt, siren: Siren,
  calculator: Calculator, percent: Percent, scale: Scale, lock: Lock, building: Building2, factory: Factory, church: Church,
  store: Store, tag: Tag, target: Target, handshake: Handshake, users: Users, scissors: Scissors, umbrella: Umbrella,
  sun: Sun, star: Star, flag: Flag, leaf: Leaf, cat: Cat, dog: Dog, fish: Fish, trophy: Trophy, medal: Medal, crown: Crown,
  rocket: Rocket, archive: Archive, transfer: ArrowLeftRight, help: CircleHelp,
};

export const ICON_KEYS = Object.keys(ICONS);
const FALLBACK = CircleHelp;

export function AppIcon({ name, size = 20, className, strokeWidth = 2 }: { name: string; size?: number; className?: string; strokeWidth?: number }) {
  const C = ICONS[name] ?? FALLBACK;
  return <C size={size} className={className} strokeWidth={strokeWidth} aria-hidden />;
}
