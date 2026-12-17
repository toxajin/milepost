import { columns, readCsv } from '../trips/rules.js';

// Synthetic routes for an independent interview exercise.
export const demoRows = readCsv(
  columns +
    '\n' +
    `TR-1815,1,2026-09-15,Sam Altman,Toronto to Hamilton,68,71
TR-1814,1,2026-09-15,Lisa Su,Niagara Falls to Toronto,130,147
TR-1813,1,2026-09-14,Jensen Huang,Hamilton to Niagara Falls,74,76
TR-1812,1,2026-09-14,Grace Hopper,Toronto to London,194,198
TR-1811,1,2026-09-13,Tim Cook,Toronto to Niagara Falls,134,132
TR-1810,1,2026-09-12,Ada Lovelace,Niagara Falls to London,230,189
TR-1809,1,2026-09-11,Linus Torvalds,Toronto to St. Catharines,114,118
TR-1808,1,2026-09-10,Satya Nadella,Toronto to Barrie,112,115
TR-1807,1,2026-09-09,Lisa Su,Toronto to Oshawa,62,59
TR-1806,1,2026-09-08,Tim Cook,Toronto to Belleville,192,196
TR-1805,1,2026-09-07,Jensen Huang,Toronto to Oakville,46,45
TR-1804,1,2026-09-06,Grace Hopper,St. Catharines to Kitchener,117,118
TR-1803,1,2026-09-05,Ada Lovelace,Toronto to Stratford,153,156
TR-1802,1,2026-09-04,Linus Torvalds,Hamilton to Barrie,164,166
TR-1801,1,2026-09-03,Tim Cook,Toronto to Guelph,99,101
TR-1800,1,2026-09-02,Satya Nadella,Niagara Falls to Oshawa,184,189
TR-1799,1,2026-09-01,Jensen Huang,Toronto to Cambridge,96,98`,
);
export const sample =
  columns +
  '\n' +
  `TR-1814,2,2026-09-15,Lisa Su,Niagara Falls to Toronto,146,147
TR-1816,1,2026-09-16,Sam Altman,Hamilton to Niagara Falls,72,78
TR-1817,1,2026-09-16,Tim Cook,Toronto to Niagara Falls,130,133`;
