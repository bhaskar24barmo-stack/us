import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ONLYUS_ROOT = path.resolve(__dirname, '..', '..', '..');
export const REPO_ROOT = path.resolve(ONLYUS_ROOT, '..');
export const SRC_ROOT = path.join(ONLYUS_ROOT, 'src');
export const ANDROID_ROOT = path.join(ONLYUS_ROOT, 'android');
export const ANDROID_APP_ROOT = path.join(ANDROID_ROOT, 'app');
export const SUPABASE_ROOT = path.join(ONLYUS_ROOT, 'supabase');

/**
 * Safely resolves a relative path from ONLYUS_ROOT or REPO_ROOT and reads UTF-8 text.
 * Returns null if the file does not exist (never throws ENOENT).
 */
export function readTextSafe(relPath, base = ONLYUS_ROOT) {
  const fullPath = path.isAbsolute(relPath) ? relPath : path.join(base, relPath);
  try {
    if (!fs.existsSync(fullPath)) return null;
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) return null;
    return fs.readFileSync(fullPath, 'utf8');
  } catch {
    return null;
  }
}

export function readBufferSafe(relPath, base = ONLYUS_ROOT) {
  const fullPath = path.isAbsolute(relPath) ? relPath : path.join(base, relPath);
  try {
    if (!fs.existsSync(fullPath)) return null;
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) return null;
    return fs.readFileSync(fullPath);
  } catch {
    return null;
  }
}

export function readJsonSafe(relPath, base = ONLYUS_ROOT) {
  const raw = readTextSafe(relPath, base);
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function existsSafe(relPath, base = ONLYUS_ROOT) {
  const fullPath = path.isAbsolute(relPath) ? relPath : path.join(base, relPath);
  try {
    return fs.existsSync(fullPath);
  } catch {
    return false;
  }
}

export function listFilesSafe(relDir, predicate = () => true, base = ONLYUS_ROOT) {
  const rootDir = path.isAbsolute(relDir) ? relDir : path.join(base, relDir);
  if (!fs.existsSync(rootDir)) return [];
  const results = [];
  const stack = [rootDir];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && predicate(full, entry.name)) {
        results.push(full);
      }
    }
  }
  return results.sort();
}

export function findFilesContaining(relDir, pattern, extFilter = /\.(ts|tsx|js|jsx|mjs|kt|java|xml|sql)$/) {
  const files = listFilesSafe(relDir, (_full, name) => extFilter.test(name));
  const matches = [];
  for (const file of files) {
    const content = readTextSafe(file);
    if (content && (typeof pattern === 'string' ? content.includes(pattern) : pattern.test(content))) {
      matches.push({ file, content });
    }
  }
  return matches;
}

/**
 * Finds the matching closing dollar-quote tag ($tag$) for a DO block while skipping
 * line comments (--), nested block comments (/* ... *\/), single-quoted literals ('...'),
 * and nested dollar-quoted literals with different tags ($q$...$q$).
 */
function findDoBlockEnd(sql, startIdx, openDelim) {
  let i = startIdx;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Line comment --
    if (ch === '-' && next === '-') {
      i += 2;
      while (i < len && sql[i] !== '\n') i++;
      continue;
    }

    // Nested block comment /* ... */
    if (ch === '/' && next === '*') {
      let depth = 1;
      i += 2;
      while (i < len && depth > 0) {
        if (sql[i] === '/' && sql[i + 1] === '*') {
          depth++;
          i += 2;
        } else if (sql[i] === '*' && sql[i + 1] === '/') {
          depth--;
          i += 2;
        } else {
          i++;
        }
      }
      continue;
    }

    // Single-quoted literal '...' (with '' escape)
    if (ch === "'") {
      i++;
      while (i < len) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
        } else if (sql[i] === "'") {
          i++;
          break;
        } else {
          i++;
        }
      }
      continue;
    }

    // Dollar-quote boundary
    if (ch === '$') {
      if (sql.startsWith(openDelim, i)) {
        return i;
      }
      const rest = sql.slice(i);
      const nestedMatch = rest.match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (nestedMatch) {
        const nestedDelim = nestedMatch[0];
        const nestedEnd = sql.indexOf(nestedDelim, i + nestedDelim.length);
        if (nestedEnd !== -1) {
          i = nestedEnd + nestedDelim.length;
          continue;
        }
      }
    }

    i++;
  }

  return -1;
}

/**
 * Strips SQL line comments (--), nested block comments (/* ... *\/),
 * single-quoted string literals ('...'), and non-DO dollar-quoted string bodies ($tag$...$tag$).
 * Preserves the body of `DO [LANGUAGE <ident>] $tag$ ... $tag$` blocks so destructive DDL inside DO blocks is still inspected.
 */
export function stripSqlCommentsAndLiterals(sql) {
  if (typeof sql !== 'string') return '';
  let out = '';
  let i = 0;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Line comment --
    if (ch === '-' && next === '-') {
      i += 2;
      while (i < len && sql[i] !== '\n') i++;
      out += ' ';
      continue;
    }

    // Block comment /* ... */ (supports Postgres nesting)
    if (ch === '/' && next === '*') {
      let depth = 1;
      i += 2;
      while (i < len && depth > 0) {
        if (sql[i] === '/' && sql[i + 1] === '*') {
          depth++;
          i += 2;
        } else if (sql[i] === '*' && sql[i + 1] === '/') {
          depth--;
          i += 2;
        } else {
          i++;
        }
      }
      out += ' ';
      continue;
    }

    // Single-quoted string literal '...' (with '' escape)
    if (ch === "'") {
      i++;
      while (i < len) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
        } else if (sql[i] === "'") {
          i++;
          break;
        } else {
          i++;
        }
      }
      out += " '__STR__' ";
      continue;
    }

    // Dollar-quoted block $tag$...$tag$
    if (ch === '$') {
      const rest = sql.slice(i);
      const tagMatch = rest.match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (tagMatch) {
        const delim = tagMatch[0];
        const prefixBeforeDollar = out.trimEnd();
        const isDoBlock = /(?:^|[\s;])DO(?:\s+LANGUAGE\s+(?:"[^"]+"|[A-Za-z_][A-Za-z0-9_]*|'__STR__'))?$/i.test(
          prefixBeforeDollar
        );
        const endIdx = isDoBlock
          ? findDoBlockEnd(sql, i + delim.length, delim)
          : sql.indexOf(delim, i + delim.length);

        if (endIdx !== -1) {
          const inner = sql.slice(i + delim.length, endIdx);
          if (isDoBlock) {
            // Recursively strip comments/literals inside the DO block body while preserving statements
            out += ' ' + stripSqlCommentsAndLiterals(inner) + ' ';
          } else {
            out += ' __DOLLAR_STR__ ';
          }
          i = endIdx + delim.length;
          continue;
        }
      }
    }

    out += ch;
    i++;
  }

  return out;
}

/**
 * Extracts dynamic SQL string payloads from `EXECUTE '...'`, `EXECUTE $q$...$q$`,
 * and `EXECUTE format(...)` inside PostgreSQL DO blocks so hidden DDL/DML cannot evade static analysis.
 */
function extractDoExecutedPayloads(sql) {
  if (typeof sql !== 'string') return [];
  const payloads = [];

  const scanDoBody = (body) => {
    let i = 0;
    const len = body.length;
    while (i < len) {
      const ch = body[i];
      const next = body[i + 1];

      if (ch === '-' && next === '-') {
        i += 2;
        while (i < len && body[i] !== '\n') i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        let depth = 1;
        i += 2;
        while (i < len && depth > 0) {
          if (body[i] === '/' && body[i + 1] === '*') {
            depth++;
            i += 2;
          } else if (body[i] === '*' && body[i + 1] === '/') {
            depth--;
            i += 2;
          } else {
            i++;
          }
        }
        continue;
      }
      if (ch === "'") {
        i++;
        while (i < len) {
          if (body[i] === "'" && body[i + 1] === "'") i += 2;
          else if (body[i] === "'") {
            i++;
            break;
          } else i++;
        }
        continue;
      }
      if (ch === '$') {
        const m = body.slice(i).match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
        if (m) {
          const end = body.indexOf(m[0], i + m[0].length);
          if (end !== -1) {
            i = end + m[0].length;
            continue;
          }
        }
      }

      if (/[A-Za-z_]/.test(ch)) {
        const start = i;
        while (i < len && /[A-Za-z0-9_$]/.test(body[i])) i++;
        const word = body.slice(start, i);

        // Recurse into nested DO blocks
        if (/^DO$/i.test(word)) {
          let j = i;
          while (j < len) {
            if (body[j] === '-' && body[j + 1] === '-') {
              j += 2;
              while (j < len && body[j] !== '\n') j++;
              continue;
            }
            if (body[j] === '/' && body[j + 1] === '*') {
              let d = 1;
              j += 2;
              while (j < len && d > 0) {
                if (body[j] === '/' && body[j + 1] === '*') { d++; j += 2; }
                else if (body[j] === '*' && body[j + 1] === '/') { d--; j += 2; }
                else j++;
              }
              continue;
            }
            if (/\s/.test(body[j])) { j++; continue; }
            if (/^LANGUAGE$/i.test(body.slice(j, j + 8)) && /\s/.test(body[j + 8] || '')) {
              j += 8;
              while (j < len && /\s/.test(body[j])) j++;
              if (body[j] === "'") {
                j++;
                while (j < len && body[j] !== "'") j++;
                j++;
              } else {
                while (j < len && /[A-Za-z0-9_"]/.test(body[j])) j++;
              }
              continue;
            }
            if (body[j] === '$') {
              const dm = body.slice(j).match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
              if (dm) {
                const end = findDoBlockEnd(body, j + dm[0].length, dm[0]);
                if (end !== -1) {
                  scanDoBody(body.slice(j + dm[0].length, end));
                  i = end + dm[0].length;
                }
              }
            }
            break;
          }
          continue;
        }

        if (/^EXECUTE$/i.test(word)) {
          // Check next non-ws/comment token isn't FUNCTION or PROCEDURE
          let k = i;
          while (k < len && /\s/.test(body[k])) k++;
          const nextWordMatch = body.slice(k).match(/^(FUNCTION|PROCEDURE)\b/i);
          if (nextWordMatch) continue;

          // Collect string literals inside EXECUTE ... ; (joining || segments)
          const execLiterals = [];
          while (k < len && body[k] !== ';') {
            if (body[k] === '-' && body[k + 1] === '-') {
              k += 2;
              while (k < len && body[k] !== '\n') k++;
              continue;
            }
            if (body[k] === '/' && body[k + 1] === '*') {
              let d = 1;
              k += 2;
              while (k < len && d > 0) {
                if (body[k] === '/' && body[k + 1] === '*') { d++; k += 2; }
                else if (body[k] === '*' && body[k + 1] === '/') { d--; k += 2; }
                else k++;
              }
              continue;
            }
            if (body[k] === "'") {
              k++;
              let lit = '';
              while (k < len) {
                if (body[k] === "'" && body[k + 1] === "'") {
                  lit += "'";
                  k += 2;
                } else if (body[k] === "'") {
                  k++;
                  break;
                } else {
                  lit += body[k];
                  k++;
                }
              }
              execLiterals.push(lit);
              continue;
            }
            if (body[k] === '$') {
              const qm = body.slice(k).match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
              if (qm) {
                const qDelim = qm[0];
                const qEnd = body.indexOf(qDelim, k + qDelim.length);
                if (qEnd !== -1) {
                  execLiterals.push(body.slice(k + qDelim.length, qEnd));
                  k = qEnd + qDelim.length;
                  continue;
                }
              }
            }
            k++;
          }
          if (execLiterals.length > 0) {
            payloads.push(execLiterals.join(' '));
          }
          i = k;
        }
        continue;
      }

      i++;
    }
  };

  // Scan top-level SQL for DO blocks
  let i = 0;
  const len = sql.length;
  let lastWord = '';
  let prevWord = '';

  while (i < len) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (ch === '-' && next === '-') {
      i += 2;
      while (i < len && sql[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      let depth = 1;
      i += 2;
      while (i < len && depth > 0) {
        if (sql[i] === '/' && sql[i + 1] === '*') { depth++; i += 2; }
        else if (sql[i] === '*' && sql[i + 1] === '/') { depth--; i += 2; }
        else i++;
      }
      continue;
    }
    if (ch === "'") {
      i++;
      while (i < len) {
        if (sql[i] === "'" && sql[i + 1] === "'") i += 2;
        else if (sql[i] === "'") { i++; break; }
        else i++;
      }
      prevWord = lastWord;
      lastWord = "'__STR__'";
      continue;
    }
    if (ch === '$') {
      const m = sql.slice(i).match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (m) {
        const delim = m[0];
        const isDo = /^DO$/i.test(lastWord) || /^DO$/i.test(prevWord);
        const end = isDo
          ? findDoBlockEnd(sql, i + delim.length, delim)
          : sql.indexOf(delim, i + delim.length);
        if (end !== -1) {
          if (isDo) {
            scanDoBody(sql.slice(i + delim.length, end));
          }
          i = end + delim.length;
          prevWord = '';
          lastWord = '';
          continue;
        }
      }
    }
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < len && /[A-Za-z0-9_"]/.test(sql[i])) i++;
      const word = sql.slice(start, i);
      if (/^DO$/i.test(word)) {
        prevWord = '';
        lastWord = 'DO';
      } else if (/^LANGUAGE$/i.test(word) && lastWord === 'DO') {
        prevWord = 'DO';
        lastWord = 'LANGUAGE';
      } else if (prevWord === 'DO' && lastWord === 'LANGUAGE') {
        prevWord = 'DO';
        lastWord = word;
      } else {
        prevWord = '';
        lastWord = word;
      }
      continue;
    }
    if (ch === ';') {
      prevWord = '';
      lastWord = '';
    }
    i++;
  }

  return payloads;
}

function normalizeTableName(raw) {
  return raw.replace(/"/g, '').replace(/^public\./i, '').trim().toLowerCase();
}

function normalizeIdentifier(raw) {
  return raw.replace(/"/g, '').trim().toLowerCase();
}

const SQL_IDENT = '(?:"[^"]+"|[A-Za-z0-9_]+)';
const SQL_QIDENT = '(?:"[^"]+"(?:\\."[^"]+")?|(?:"[^"]+"|[A-Za-z0-9_]+)(?:\\.(?:"[^"]+"|[A-Za-z0-9_]+))?)';

/**
 * Analyzes PostgreSQL migration SQL for strict additive compatibility.
 * Returns { ok, destructiveFindings, unpairedDrops, missingGuards, tablesCreated, rlsEnabledTables, policiesCreated }.
 */
export function analyzeMigrationSql(sql) {
  const stripped = stripSqlCommentsAndLiterals(sql);
  const statements = stripped
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  const destructiveFindings = [];
  const unpairedDrops = [];
  const missingGuards = [];

  const destructivePatterns = [
    { name: 'DROP TABLE', regex: /\bDROP\s+TABLE\b/i },
    { name: 'DROP SCHEMA', regex: /\bDROP\s+SCHEMA\b/i },
    { name: 'DROP COLUMN', regex: /\bDROP\s+COLUMN\b/i },
    { name: 'DROP FUNCTION', regex: /\bDROP\s+FUNCTION\b/i },
    { name: 'DROP TYPE', regex: /\bDROP\s+TYPE\b/i },
    { name: 'DROP INDEX', regex: /\bDROP\s+INDEX\b/i },
    { name: 'TRUNCATE', regex: /\bTRUNCATE\b/i },
    { name: 'DELETE FROM', regex: /\bDELETE\s+FROM\b/i },
    {
      name: 'ALTER COLUMN TYPE',
      regex: /\bALTER\s+TABLE\b[\s\S]*?\bALTER\s+(?:COLUMN\s+)?(?:"[^"]+"|[A-Za-z_][A-Za-z0-9_]*)\s+(?:SET\s+DATA\s+)?TYPE\b/i,
    },
    {
      name: 'ALTER COLUMN SET NOT NULL',
      regex: /\bALTER\s+TABLE\b[\s\S]*?\bALTER\s+(?:COLUMN\s+)?(?:"[^"]+"|[A-Za-z_][A-Za-z0-9_]*)\s+SET\s+NOT\s+NULL\b/i,
    },
  ];

  // Also inspect dynamic EXECUTE '...' / EXECUTE $q$...$q$ / EXECUTE format(...) inside DO blocks
  for (const execSql of extractDoExecutedPayloads(sql)) {
    const execStripped = stripSqlCommentsAndLiterals(execSql);
    const execStmts = execStripped
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const estmt of execStmts) {
      for (const pat of destructivePatterns) {
        if (pat.regex.test(estmt)) {
          destructiveFindings.push(`DO EXECUTE (${pat.name}): ${estmt.slice(0, 120)}`);
        }
      }
    }
  }

  const dropPolicies = [];
  const createPolicies = [];
  const dropTriggers = [];
  const createTriggers = [];
  const dropConstraints = [];
  const addConstraints = [];

  const tablesCreated = [];
  const rlsEnabledTables = new Set();
  const policiesByTable = new Map();

  const dpRegex = new RegExp(`\\bDROP\\s+POLICY\\s+IF\\s+EXISTS\\s+(${SQL_IDENT})\\s+ON\\s+(${SQL_QIDENT})`, 'i');
  const cpRegex = new RegExp(`\\bCREATE\\s+POLICY\\s+(${SQL_IDENT})\\s+ON\\s+(${SQL_QIDENT})`, 'i');
  const dtRegex = new RegExp(`\\bDROP\\s+TRIGGER\\s+IF\\s+EXISTS\\s+(${SQL_IDENT})\\s+ON\\s+(${SQL_QIDENT})`, 'i');
  const ctRegex = new RegExp(`\\bCREATE\\s+TRIGGER\\s+(${SQL_IDENT})(?=[\\s(]|$)[\\s\\S]*?\\bON\\s+(${SQL_QIDENT})`, 'i');
  const dcRegex = new RegExp(`\\bALTER\\s+TABLE\\s+(?:ONLY\\s+)?(${SQL_QIDENT})\\s+DROP\\s+CONSTRAINT\\s+IF\\s+EXISTS\\s+(${SQL_IDENT})`, 'i');
  const acRegex = new RegExp(`\\bALTER\\s+TABLE\\s+(?:ONLY\\s+)?(${SQL_QIDENT})\\s+ADD\\s+CONSTRAINT\\s+(${SQL_IDENT})`, 'i');
  const ctblRegex = new RegExp(`\\bCREATE\\s+TABLE\\s+(IF\\s+NOT\\s+EXISTS\\s+)?(${SQL_QIDENT})`, 'i');
  const addColRegex = new RegExp(
    `\\bADD\\s+(?:COLUMN\\s+)?(IF\\s+NOT\\s+EXISTS\\s+)?(?!(?:CONSTRAINT|PRIMARY|UNIQUE|CHECK|FOREIGN|EXCLUDE)\\b)(${SQL_IDENT})`,
    'gi'
  );
  const cidxRegex = new RegExp(
    `\\bCREATE\\s+(?:UNIQUE\\s+)?INDEX\\s+(?:CONCURRENTLY\\s+)?(IF\\s+NOT\\s+EXISTS\\s+)?(${SQL_IDENT})`,
    'i'
  );
  const rlsRegex = new RegExp(`\\bALTER\\s+TABLE\\s+(?:ONLY\\s+)?(${SQL_QIDENT})\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY\\b`, 'i');

  for (const stmt of statements) {
    for (const pat of destructivePatterns) {
      if (pat.regex.test(stmt)) {
        destructiveFindings.push(`${pat.name}: ${stmt.slice(0, 120)}`);
      }
    }

    // Track DROP POLICY IF EXISTS / CREATE POLICY
    const dp = stmt.match(dpRegex);
    if (dp) {
      dropPolicies.push({ policy: normalizeIdentifier(dp[1]), table: normalizeTableName(dp[2]) });
    } else if (/\bDROP\s+POLICY\b/i.test(stmt)) {
      unpairedDrops.push(`DROP POLICY without IF EXISTS: ${stmt.slice(0, 120)}`);
    }

    const cp = stmt.match(cpRegex);
    if (cp) {
      const policy = normalizeIdentifier(cp[1]);
      const table = normalizeTableName(cp[2]);
      createPolicies.push({ policy, table });
      if (!policiesByTable.has(table)) policiesByTable.set(table, []);
      policiesByTable.get(table).push(policy);
    }

    // Track DROP TRIGGER IF EXISTS / CREATE TRIGGER
    const dt = stmt.match(dtRegex);
    if (dt) {
      dropTriggers.push({ trigger: normalizeIdentifier(dt[1]), table: normalizeTableName(dt[2]) });
    } else if (/\bDROP\s+TRIGGER\b/i.test(stmt)) {
      unpairedDrops.push(`DROP TRIGGER without IF EXISTS: ${stmt.slice(0, 120)}`);
    }

    const ct = stmt.match(ctRegex);
    if (ct) {
      createTriggers.push({ trigger: normalizeIdentifier(ct[1]), table: normalizeTableName(ct[2]) });
    }

    // Track DROP CONSTRAINT IF EXISTS / ADD CONSTRAINT
    const dc = stmt.match(dcRegex);
    if (dc) {
      dropConstraints.push({ table: normalizeTableName(dc[1]), constraint: normalizeIdentifier(dc[2]) });
    } else if (/\bDROP\s+CONSTRAINT\b/i.test(stmt)) {
      unpairedDrops.push(`DROP CONSTRAINT without IF EXISTS: ${stmt.slice(0, 120)}`);
    }

    const ac = stmt.match(acRegex);
    if (ac) {
      addConstraints.push({ table: normalizeTableName(ac[1]), constraint: normalizeIdentifier(ac[2]) });
    }

    // Check CREATE TABLE IF NOT EXISTS
    const ctbl = stmt.match(ctblRegex);
    if (ctbl) {
      const hasIfNotExists = Boolean(ctbl[1]);
      const tbl = normalizeTableName(ctbl[2]);
      tablesCreated.push(tbl);
      if (!hasIfNotExists) {
        missingGuards.push(`CREATE TABLE without IF NOT EXISTS on ${tbl}`);
      }
    }

    // Check ADD [COLUMN] IF NOT EXISTS inside ALTER TABLE statements
    if (/\bALTER\s+TABLE\b/i.test(stmt)) {
      const addColMatches = stmt.matchAll(addColRegex);
      for (const m of addColMatches) {
        if (!m[1]) {
          missingGuards.push(`ADD COLUMN without IF NOT EXISTS: ${m[2]}`);
        }
      }
    }

    // Check CREATE INDEX IF NOT EXISTS
    const cidx = stmt.match(cidxRegex);
    if (cidx && !cidx[1]) {
      missingGuards.push(`CREATE INDEX without IF NOT EXISTS: ${cidx[2]}`);
    }

    // Check ENABLE ROW LEVEL SECURITY
    const rls = stmt.match(rlsRegex);
    if (rls) {
      rlsEnabledTables.add(normalizeTableName(rls[1]));
    }
  }

  for (const dp of dropPolicies) {
    const found = createPolicies.some((cp) => cp.policy === dp.policy && cp.table === dp.table);
    if (!found) {
      unpairedDrops.push(`Unpaired DROP POLICY IF EXISTS ${dp.policy} ON ${dp.table}`);
    }
  }

  for (const dt of dropTriggers) {
    const found = createTriggers.some((ct) => ct.trigger === dt.trigger && ct.table === dt.table);
    if (!found) {
      unpairedDrops.push(`Unpaired DROP TRIGGER IF EXISTS ${dt.trigger} ON ${dt.table}`);
    }
  }

  for (const dc of dropConstraints) {
    const found = addConstraints.some((ac) => ac.constraint === dc.constraint && ac.table === dc.table);
    if (!found) {
      unpairedDrops.push(`Unpaired DROP CONSTRAINT IF EXISTS ${dc.constraint} ON ${dc.table}`);
    }
  }

  const tablesWithoutRls = tablesCreated.filter((t) => !rlsEnabledTables.has(t));
  const tablesWithoutPolicies = tablesCreated.filter((t) => !(policiesByTable.get(t)?.length > 0));

  const ok =
    destructiveFindings.length === 0 &&
    unpairedDrops.length === 0 &&
    missingGuards.length === 0 &&
    tablesWithoutRls.length === 0 &&
    tablesWithoutPolicies.length === 0;

  return {
    ok,
    destructiveFindings,
    unpairedDrops,
    missingGuards,
    tablesCreated,
    rlsEnabledTables: Array.from(rlsEnabledTables),
    tablesWithoutRls,
    tablesWithoutPolicies,
    policiesCreated: createPolicies,
  };
}

/**
 * Validates that a Buffer/Uint8Array is a real GIF87a or GIF89a binary file.
 * Rejects 0-byte stubs, small placeholders (<100 bytes), plain-ASCII spoofs, and missing headers/dimensions/blocks.
 * Trims trailing 0x00 padding bytes before verifying the 0x3B GIF trailer byte.
 */
export function isValidGifBuffer(buf) {
  if (!buf || typeof buf.length !== 'number') return false;
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (bytes.length <= 100) return false;

  // Trim trailing 0x00 padding bytes before checking 0x3B trailer
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0x00) {
    end--;
  }
  if (end <= 14 || bytes[end - 1] !== 0x3b) return false;

  const header = String.fromCharCode(
    bytes[0],
    bytes[1],
    bytes[2],
    bytes[3],
    bytes[4],
    bytes[5]
  );
  if (header !== 'GIF87a' && header !== 'GIF89a') return false;

  // Logical Screen Descriptor width (bytes 6..7) & height (bytes 8..9), little-endian
  const width = bytes[6] | (bytes[7] << 8);
  const height = bytes[8] | (bytes[9] << 8);
  if (width <= 0 || height <= 0) return false;

  const packed = bytes[10];
  const gctFlag = (packed & 0x80) !== 0;
  const gctSize = gctFlag ? 3 * (1 << ((packed & 0x07) + 1)) : 0;
  let pos = 13 + gctSize;
  if (pos >= end - 1) return false;

  // First byte after header + optional Global Color Table must be a GIF block introducer (0x2C or 0x21)
  if (bytes[pos] !== 0x2c && bytes[pos] !== 0x21) return false;

  let sawImageDescriptor = false;
  let sawExtension = false;

  while (pos < end - 1) {
    const marker = bytes[pos];
    if (marker === 0x21) {
      // Extension block: 0x21 <label> <sub-blocks...> 0x00
      sawExtension = true;
      if (pos + 2 >= end) return false;
      pos += 2;
      while (pos < end && bytes[pos] !== 0x00) {
        const subLen = bytes[pos];
        pos += 1 + subLen;
      }
      if (pos >= end || bytes[pos] !== 0x00) return false;
      pos++;
    } else if (marker === 0x2c) {
      // Image Descriptor: 0x2C <left(2)> <top(2)> <w(2)> <h(2)> <packed(1)> [LCT] <lzwMin(1)> <sub-blocks...> 0x00
      sawImageDescriptor = true;
      if (pos + 10 >= end) return false;
      const imgPacked = bytes[pos + 9];
      const lctFlag = (imgPacked & 0x80) !== 0;
      const lctSize = lctFlag ? 3 * (1 << ((imgPacked & 0x07) + 1)) : 0;
      pos += 10 + lctSize;
      if (pos >= end) return false;
      const lzwMin = bytes[pos];
      if (lzwMin < 1 || lzwMin > 12) return false;
      pos++;
      while (pos < end && bytes[pos] !== 0x00) {
        const subLen = bytes[pos];
        pos += 1 + subLen;
      }
      if (pos >= end || bytes[pos] !== 0x00) return false;
      pos++;
    } else if (marker === 0x3b) {
      break;
    } else {
      return false;
    }
  }

  return (sawImageDescriptor || sawExtension) && pos === end - 1 && bytes[pos] === 0x3b;
}

function parseXmlAttributes(attrText) {
  const attrs = {};
  const regex = /([A-Za-z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = regex.exec(attrText)) !== null) {
    attrs[m[1]] = m[2] !== undefined ? m[2] : m[3];
  }
  return attrs;
}

function extractTagBlocks(xml, tagName) {
  const blocks = [];
  const regex = new RegExp(`<${tagName}\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/${tagName}>)`, 'g');
  let m;
  while ((m = regex.exec(xml)) !== null) {
    const attrs = parseXmlAttributes(m[1] || '');
    const body = m[2] || '';
    const actions = [];
    const actionRegex = /<action\b([^>]*?)\/?>(?:<\/action>)?/g;
    let am;
    while ((am = actionRegex.exec(body)) !== null) {
      const aAttrs = parseXmlAttributes(am[1] || '');
      if (aAttrs['android:name']) actions.push(aAttrs['android:name']);
    }
    const metaData = [];
    const metaRegex = /<meta-data\b([^>]*?)\/?>(?:<\/meta-data>)?/g;
    let mm;
    while ((mm = metaRegex.exec(body)) !== null) {
      metaData.push(parseXmlAttributes(mm[1] || ''));
    }
    blocks.push({ attrs, body, actions, metaData });
  }
  return blocks;
}

/**
 * Dynamically parses AndroidManifest.xml without hardcoding Kotlin class names.
 * Strips XML comments before parsing components and supports both single- and double-quoted attributes.
 */
export function parseManifestComponents(manifestXml) {
  if (!manifestXml) {
    return { permissions: [], services: [], receivers: [], providers: [], activities: [] };
  }
  const cleanedXml = manifestXml.replace(/<!--[\s\S]*?-->/g, '');
  const permissions = [];
  const permRegex = /<uses-permission\b([^>]*?)\/?>(?:<\/uses-permission>)?/g;
  let pm;
  while ((pm = permRegex.exec(cleanedXml)) !== null) {
    const attrs = parseXmlAttributes(pm[1] || '');
    if (attrs['android:name']) permissions.push(attrs['android:name']);
  }

  return {
    permissions,
    services: extractTagBlocks(cleanedXml, 'service'),
    receivers: extractTagBlocks(cleanedXml, 'receiver'),
    providers: extractTagBlocks(cleanedXml, 'provider'),
    activities: extractTagBlocks(cleanedXml, 'activity'),
  };
}

/**
 * Resolves a manifest `android:name` (e.g. `.ime.OnlyUsImeService` or `com.onlyus.app.Foo`)
 * to its actual Kotlin/Java source file under android/app/src/main/{kotlin,java}.
 */
export function resolveAndroidClassFile(androidName, defaultPackage = 'com.onlyus.app') {
  if (!androidName) return null;
  const fqcn = androidName.startsWith('.')
    ? `${defaultPackage}${androidName}`
    : androidName.includes('.')
    ? androidName
    : `${defaultPackage}.${androidName}`;
  const relClassPath = fqcn.replace(/\./g, path.sep);
  const roots = [
    path.join(ANDROID_APP_ROOT, 'src', 'main', 'kotlin'),
    path.join(ANDROID_APP_ROOT, 'src', 'main', 'java'),
  ];
  for (const root of roots) {
    for (const ext of ['.kt', '.java']) {
      const candidate = path.join(root, `${relClassPath}${ext}`);
      if (fs.existsSync(candidate)) {
        return { path: candidate, content: fs.readFileSync(candidate, 'utf8'), fqcn };
      }
    }
  }
  return null;
}

/**
 * Resolves `@xml/foo` or `@layout/bar` to its file under android/app/src/main/res/.
 */
export function resolveXmlResource(resourceRef) {
  if (!resourceRef || !resourceRef.startsWith('@')) return null;
  const match = resourceRef.match(/^@(xml|layout)\/([A-Za-z0-9_]+)$/);
  if (!match) return null;
  const fullPath = path.join(ANDROID_APP_ROOT, 'src', 'main', 'res', match[1], `${match[2]}.xml`);
  if (!fs.existsSync(fullPath)) return null;
  return { path: fullPath, content: fs.readFileSync(fullPath, 'utf8') };
}

const ALLOWED_REMOTEVIEWS_TAGS = new Set([
  'LinearLayout',
  'RelativeLayout',
  'FrameLayout',
  'GridLayout',
  'TextView',
  'ImageView',
  'Button',
  'ImageButton',
  'ProgressBar',
  'AnalogClock',
  'Chronometer',
  'TextClock',
  'ViewFlipper',
  'View',
  'Space',
  'merge',
  'include',
]);

const FORBIDDEN_REMOTEVIEWS_TAGS = new Set([
  'WebView',
  'RecyclerView',
  'androidx.recyclerview.widget.RecyclerView',
  'ListView',
  'GridView',
  'VideoView',
  'EditText',
  'ScrollView',
  'androidx.core.widget.NestedScrollView',
  'NestedScrollView',
  'ViewPager',
  'androidx.viewpager2.widget.ViewPager2',
  'androidx.constraintlayout.widget.ConstraintLayout',
  'ConstraintLayout',
  'androidx.cardview.widget.CardView',
  'CardView',
]);

/**
 * Validates an AppWidget layout XML strictly against Android RemoteViews constraints.
 */
export function validateRemoteViewsLayout(layoutXml) {
  if (!layoutXml || typeof layoutXml !== 'string') {
    return { ok: false, tags: [], forbiddenTags: [], unknownTags: [], ids: [] };
  }
  const stripped = layoutXml.replace(/<!--[\s\S]*?-->/g, '');
  const tags = [];
  const tagRegex = /<([A-Za-z0-9_.]+)(?=[\s/>])/g;
  let tm;
  while ((tm = tagRegex.exec(stripped)) !== null) {
    const tag = tm[1];
    if (tag.startsWith('?')) continue;
    tags.push(tag);
  }

  const forbiddenTags = [];
  const unknownTags = [];
  for (const tag of tags) {
    if (FORBIDDEN_REMOTEVIEWS_TAGS.has(tag)) {
      forbiddenTags.push(tag);
    } else if (!ALLOWED_REMOTEVIEWS_TAGS.has(tag)) {
      unknownTags.push(tag);
    }
  }

  const ids = [];
  const idRegex = /android:id\s*=\s*(?:"@\+?id\/([A-Za-z0-9_]+)"|'@\+?id\/([A-Za-z0-9_]+)')/g;
  let im;
  while ((im = idRegex.exec(stripped)) !== null) {
    ids.push(im[1] || im[2]);
  }

  return {
    ok: tags.length > 0 && forbiddenTags.length === 0 && unknownTags.length === 0,
    tags,
    forbiddenTags,
    unknownTags,
    ids,
  };
}
