/** Reads KEY=value lines. Comments, blanks and names no shell would accept are left out. */
export function parseEnv(text: string): [name: string, value: string][] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line): [string, string] => {
      const at = line.indexOf("=");
      const name = line.slice(0, at).trim().replace(/^export\s+/, "");
      return [name, line.slice(at + 1).trim().replace(/^(["'])(.*)\1$/, "$2")];
    })
    .filter(([name]) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(name));
}
