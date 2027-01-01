// Usage: node set-passwords.mjs "scout password" "lead password"
import { pbkdf2Sync } from 'node:crypto';
import { writeFileSync } from 'node:fs';
const [scout, lead] = process.argv.slice(2);
if (!(scout?.length >= 10 && lead?.length >= 10) || scout === lead) {
  console.error('Give two different passwords of at least 10 characters: scout first, then lead.');
  process.exit(1);
}
const hash = p => pbkdf2Sync(p, 'titanscout-5719', 310000, 32, 'sha256').toString('hex');
writeFileSync('src/config/auth.json', JSON.stringify({ scout: hash(scout), lead: hash(lead) }, null, 2) + '\n');
console.log('Passwords saved. Rebuild and redeploy.');
