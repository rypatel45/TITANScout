import { useState } from 'react';
import { db } from './db';
import auth from './config/auth.json';

async function hashOf(password: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('titanscout-5719'), iterations: 310000 }, key, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
}

/** The password decides the role: there are no accounts. */
export default function Login() {
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState(auth.scout && auth.lead ? '' : 'Passwords are not set yet. Run set-passwords.mjs, then redeploy.');
  const enter = async () => {
    setMsg('Checking…');
    const hash = await hashOf(password);
    const role = hash === auth.lead ? 'lead' : hash === auth.scout ? 'scout' : undefined;
    if (!role) return setMsg('⚠ Wrong password.');
    await db.settings.update('me', { role });
    await db.drafts.put({ key: 'auth', value: hash });
  };
  return <div className="card space-y-3 max-w-sm mx-auto mt-16">
    <h1 className="text-3xl font-bold">TITANScout</h1>
    <label className="block">Password
      <input type="password" autoComplete="current-password" className="field mt-1" value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') enter(); }} />
    </label>
    <button className="btn w-full" onClick={enter}>Enter</button>
    <p role="status">{msg}</p>
  </div>;
}
