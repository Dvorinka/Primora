// Loaded for its side effect, before anything reads process.env: settings
// exported under the old PRIMORA_ names keep working. GRILLE_* wins.
for (const [name, value] of Object.entries(process.env)) {
  if (name.startsWith("PRIMORA_") && value) process.env[`GRILLE_${name.slice(8)}`] ||= value;
}

export {};
