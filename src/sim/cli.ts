// The balance harness: `pnpm sim` plays many games with the scripted player
// and reports how they went. `pnpm sim --games 500 --seed 1 --goal 10`.
import { simulate } from './simulate';

const flag = (name: string, fallback: number) => {
  const index = process.argv.indexOf(`--${name}`);
  const value = index < 0 ? NaN : Number(process.argv[index + 1]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

const options = {
  games: flag('games', 200),
  firstSeed: flag('seed', 1),
  goalDepth: flag('goal', 10),
  maxCommands: flag('commands', 20000),
};

const started = performance.now();
const { summary } = simulate(options);
const seconds = (performance.now() - started) / 1000;
const share = (count: number) => `${count} (${Math.round((100 * count) / summary.games)}%)`;

console.log(`${summary.games} games from seed ${options.firstSeed}, to level ${options.goalDepth}, in ${seconds.toFixed(1)}s`);
console.log(`  died          ${share(summary.died)}`);
console.log(`  won           ${share(summary.won)}`);
console.log(`  reached goal  ${share(summary.reachedGoal)}`);
console.log(`  ran out       ${share(summary.ranOut)}`);
console.log(`  median depth  ${summary.medianDepth}`);
console.log(`  mean kills    ${summary.meanKills.toFixed(1)}`);
console.log('  deaths by level');
Object.entries(summary.deathsByDepth).forEach(([depth, deaths]) => {
  console.log(`    ${depth.padStart(2)}  ${'#'.repeat(Math.ceil((40 * deaths) / summary.games))} ${deaths}`);
});
console.log('  killed by');
summary.killers.forEach(([name, runs]) => {
  console.log(`    ${name.padEnd(12)} ${runs}`);
});
