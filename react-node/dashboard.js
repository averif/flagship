const byId = (id) => document.getElementById(id);
const flagEditor = byId('flag-json');
const status = byId('status');
const freshFlag = { key: 'new-checkout', enabled: true, offValue: false, rules: [], fallthrough: { value: true } };
let token = '';
let editingKey;

async function request(path, method = 'GET', body) {
  const headers = { Authorization: `Bearer ${token}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, { method, headers, body: JSON.stringify(body) });
  if (response.status === 204) return;
  const result = await response.json();
  if (!response.ok) {
    const issues = result.issues?.map(({ path, message }) => `${path}: ${message}`).join(' ');
    throw new Error(issues || (response.status === 401 ? 'Admin token rejected.' : result.error));
  }
  return result;
}

function perform(action) {
  return async (event) => {
    event.preventDefault();
    status.textContent = '';
    try {
      await action(event);
    } catch (error) {
      status.textContent = error.message;
    }
  };
}

function editFlag(flag = freshFlag, key) {
  editingKey = key;
  byId('flag-label').textContent = key ? `Editing ${key}` : 'New flag configuration';
  flagEditor.value = JSON.stringify(flag, null, 2);
}

function row(label, actions) {
  const item = document.createElement('li');
  const text = document.createElement('span');
  text.textContent = label;
  item.append(text);
  for (const [name, action] of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.addEventListener('click', perform(action));
    item.append(button);
  }
  return item;
}

async function refresh() {
  const [flags, keys] = await Promise.all([request('/flags'), request('/keys')]);
  if (!token) return;
  byId('flags').replaceChildren(...flags.map((flag) => {
    const path = `/flags/${encodeURIComponent(flag.key)}`;
    return row(`${flag.key} · ${flag.enabled ? 'On' : 'Off'}`, [
      ['Edit', () => editFlag(flag, flag.key)],
      [flag.enabled ? 'Turn off' : 'Turn on', async () => {
        const updated = await request(path, 'PUT', { ...flag, enabled: !flag.enabled });
        if (editingKey === flag.key) editFlag(updated, flag.key);
        await refresh();
      }],
      ['Delete', async () => {
        if (!confirm(`Delete ${flag.key}?`)) return;
        await request(path, 'DELETE');
        if (editingKey === flag.key) editFlag();
        await refresh();
      }],
    ]);
  }));
  byId('keys').replaceChildren(...keys.map((key) => row(
    `${key.name} · ${key.prefix}… · ${key.revokedAt === null ? 'Active' : 'Revoked'}`,
    key.revokedAt === null ? [['Revoke', async () => {
      if (!confirm(`Revoke the key for ${key.name}?`)) return;
      await request(`/keys/${encodeURIComponent(key.id)}`, 'DELETE');
      await refresh();
    }]] : [],
  )));
}

byId('login').addEventListener('submit', perform(async (event) => {
  const form = event.currentTarget;
  token = form.elements.token.value.trim();
  try {
    await refresh();
    form.reset();
    form.hidden = true;
    byId('dashboard').hidden = false;
  } catch (error) {
    token = '';
    throw error;
  }
}));

byId('disconnect').addEventListener('click', () => {
  token = '';
  byId('secret').replaceChildren();
  byId('secret').hidden = true;
  byId('dashboard').hidden = true;
  byId('login').hidden = false;
  status.textContent = '';
  editFlag();
});

byId('new-flag').addEventListener('click', () => editFlag());
byId('flag-form').addEventListener('submit', perform(async () => {
  const flag = JSON.parse(flagEditor.value);
  const saved = editingKey === undefined
    ? await request('/flags', 'POST', flag)
    : await request(`/flags/${encodeURIComponent(editingKey)}`, 'PUT', flag);
  if (!token) return;
  editFlag(saved, saved.key);
  status.textContent = 'Flag saved.';
  await refresh();
}));

byId('key-form').addEventListener('submit', perform(async (event) => {
  const form = event.currentTarget;
  const { secret } = await request('/keys', 'POST', { name: form.elements.name.value });
  if (!token) return;
  form.reset();
  byId('secret').textContent = `Copy this SDK key now. It is shown only once: ${secret}`;
  byId('secret').hidden = false;
  await refresh();
}));

editFlag();
