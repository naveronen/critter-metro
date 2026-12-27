import type { AnimalType, LandmarkType, MissionDef, PlayerStats, TileTemplate } from './types.js';

export const PLAYERS_CATALOG: Array<{ name: string; animal: AnimalType; color: string; soft: string }> = [
  { name: 'Fox', animal: 'fox', color: '#E85D4A', soft: 'rgba(232, 93, 74, 0.16)' },
  { name: 'Bunny', animal: 'bunny', color: '#3B9EEB', soft: 'rgba(59, 158, 235, 0.16)' },
  { name: 'Frog', animal: 'frog', color: '#2EB872', soft: 'rgba(46, 184, 114, 0.16)' },
  { name: 'Bear', animal: 'bear', color: '#E6A23C', soft: 'rgba(230, 162, 60, 0.16)' }
];

export const PASSENGER_ANIMALS: AnimalType[] = ['fox', 'bunny', 'frog', 'bear', 'cat', 'penguin'];

export const LANDMARK_ICONS: Record<LandmarkType, string> = {
  ferris: '🎡',
  clock: '🕰️',
  zoo: '🦁',
  aquarium: '🐠'
};

export const TILE_TEMPLATES: TileTemplate[] = [
  { id: 'straight', short: 'Straight', icon: '🛤️', name: 'Express Straight', count: 4, edges: ['track', 'plain', 'plain', 'track', 'plain', 'plain'], trackGroups: [[0, 3]], parkGroups: [], center: 'none' },
  { id: 'curve_wide', short: 'Curve', icon: '↪️', name: 'Scenic Curve', count: 5, edges: ['track', 'plain', 'track', 'plain', 'plain', 'plain'], trackGroups: [[0, 2]], parkGroups: [], center: 'none' },
  { id: 'curve_tight', short: 'Turn', icon: '↩️', name: 'Tight Turn', count: 4, edges: ['track', 'track', 'plain', 'plain', 'plain', 'plain'], trackGroups: [[0, 1]], parkGroups: [], center: 'none' },
  { id: 'station_line', short: 'Midtown', icon: '🚉', name: 'Midtown Station', count: 4, edges: ['track', 'plain', 'plain', 'track', 'plain', 'plain'], trackGroups: [[0, 'center'], [3, 'center']], parkGroups: [], center: 'station' },
  { id: 'station_tight_y', short: 'Tight-Y', icon: '🔀', name: 'Junction Station', count: 3, edges: ['track', 'track', 'plain', 'track', 'plain', 'plain'], trackGroups: [[0, 'center'], [1, 'center'], [3, 'center']], parkGroups: [], center: 'station' },
  { id: 'station_y', short: 'Tri-Hub', icon: '✳️', name: 'Tri-Way Hub', count: 3, edges: ['track', 'plain', 'track', 'plain', 'track', 'plain'], trackGroups: [[0, 'center'], [2, 'center'], [4, 'center']], parkGroups: [], center: 'station' },
  { id: 'station_end', short: 'Terminus', icon: '🛑', name: 'Cozy Terminus', count: 4, edges: ['track', 'plain', 'plain', 'plain', 'plain', 'plain'], trackGroups: [[0, 'center']], parkGroups: [], center: 'station' },
  { id: 'park_edge', short: 'Pocket Park', icon: '🌿', name: 'Pocket Park', count: 5, edges: ['park', 'plain', 'plain', 'plain', 'plain', 'plain'], trackGroups: [], parkGroups: [[0]], center: 'none' },
  { id: 'park_corner', short: '2-Park', icon: '🌳', name: 'Botanical Corner', count: 5, edges: ['park', 'park', 'plain', 'plain', 'plain', 'plain'], trackGroups: [], parkGroups: [[0, 1]], center: 'none' },
  { id: 'big_park', short: 'Grand Park', icon: '🌲', name: 'Grand Park', count: 5, edges: ['park', 'park', 'park', 'plain', 'plain', 'plain'], trackGroups: [], parkGroups: [[0, 1, 2]], center: 'none' },
  { id: 'park_track', short: 'Park+Rail', icon: '🚆', name: 'Parkside Line', count: 5, edges: ['track', 'park', 'park', 'track', 'plain', 'plain'], trackGroups: [[0, 3]], parkGroups: [[1, 2]], center: 'none' },
  { id: 'park_curve', short: 'Park+Bend', icon: '🏞️', name: 'Greenway Bend', count: 4, edges: ['track', 'plain', 'track', 'park', 'park', 'plain'], trackGroups: [[0, 2]], parkGroups: [[3, 4]], center: 'none' },
  { id: 'park_station', short: 'Garden Stn', icon: '🌺', name: 'Garden Station', count: 4, edges: ['track', 'park', 'park', 'plain', 'plain', 'plain'], trackGroups: [[0, 'center']], parkGroups: [[1, 2]], center: 'station' },
  { id: 'landmark_plaza', short: 'Ferris', icon: '🎡', name: 'Ferris Wheel', count: 2, edges: ['plain', 'plain', 'plain', 'plain', 'plain', 'plain'], trackGroups: [], parkGroups: [], center: 'landmark', landmarkType: 'ferris' },
  { id: 'landmark_track', short: 'Clock', icon: '🕰️', name: 'Clock Tower', count: 2, edges: ['track', 'plain', 'plain', 'plain', 'plain', 'plain'], trackGroups: [[0, 'center']], parkGroups: [], center: 'landmark', landmarkType: 'clock' },
  { id: 'landmark_zoo', short: 'Zoo', icon: '🦁', name: 'Critter Zoo', count: 2, edges: ['park', 'plain', 'plain', 'plain', 'plain', 'plain'], trackGroups: [], parkGroups: [[0]], center: 'landmark', landmarkType: 'zoo' },
  { id: 'landmark_aquarium', short: 'Aquarium', icon: '🐠', name: 'City Aquarium', count: 2, edges: ['track', 'plain', 'plain', 'plain', 'plain', 'plain'], trackGroups: [[0, 'center']], parkGroups: [], center: 'landmark', landmarkType: 'aquarium' }
];

export const START_TILE: Omit<TileTemplate, 'count'> = {
  id: 'grand_central',
  short: 'Central',
  icon: '🏛️',
  name: 'Grand Central',
  edges: ['track', 'plain', 'track', 'park', 'track', 'plain'],
  trackGroups: [[0, 'center'], [2, 'center'], [4, 'center']],
  parkGroups: [[3]],
  center: 'station'
};

export const MISSION_POOL: MissionDef[] = [
  { id: 'loop', title: 'Loop Architect', desc: 'Complete a closed circular metro loop', pts: 6 },
  { id: 'express', title: 'Express Line', desc: 'Score a metro line of 4+ tiles', pts: 6 },
  { id: 'parks', title: 'Park Ranger', desc: 'Score at least 1 completed park', pts: 5 },
  { id: 'lines2', title: 'Commuter Hero', desc: 'Score 2+ completed metro lines', pts: 5 },
  { id: 'landmark', title: 'Sightseer', desc: 'Score a completed City Landmark', pts: 6 },
  { id: 'conductors', title: 'Active Conductor', desc: 'Place 4+ conductors during the game', pts: 4 }
];

export function isMissionCompleted(missionId: string, stats: PlayerStats): boolean {
  switch (missionId) {
    case 'loop': return stats.loopsCompleted >= 1;
    case 'express': return stats.longestLine >= 4;
    case 'parks': return stats.parksCompleted >= 1;
    case 'lines2': return stats.linesCompleted >= 2;
    case 'landmark': return stats.landmarksCompleted >= 1;
    case 'conductors': return stats.conductorsPlaced >= 4;
    default: return false;
  }
}

export function getMissionById(id: string): MissionDef | undefined {
  return MISSION_POOL.find(m => m.id === id);
}
