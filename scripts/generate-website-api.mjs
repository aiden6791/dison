import assert from "node:assert/strict";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const web = join(root, "apps", "website", "src");
const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
const index = await readJson(join(web, "content", "api-index.json"));
const languages = ["en", "ja", "ko", "ru", "es"];
const dictionaries = await Promise.all(
  languages.map((language) => readJson(join(web, "locales", language + ".json"))),
);

function sameKeys(actual, expected, label) {
  assert.deepEqual(Object.keys(actual).sort(), [...expected].sort(), label);
  for (const value of Object.values(actual)) {
    if (typeof value === "string") {
      assert.ok(value.trim(), label + ": empty translation");
    }
  }
}

const guideDictionaries = await readJson(join(web, "content", "guides.json"));
sameKeys(guideDictionaries, languages, "guide locales");
for (const language of languages) {
  sameKeys(guideDictionaries[language], Object.keys(guideDictionaries.en), language + " guides");
  for (const [path, body] of Object.entries(guideDictionaries[language])) {
    assert.ok(body.startsWith("# ") && body.includes("\n## "), language + " " + path);
  }
}
const entries = index.map((entry) => entry.id);
assert.equal(new Set(entries).size, entries.length);
for (const [i, dictionary] of dictionaries.entries()) {
  sameKeys(dictionary.ui, Object.keys(dictionaries[0].ui), languages[i] + " UI");
  sameKeys(dictionary.api, entries, languages[i] + " API");
  for (const entry of index) {
    assert.ok(dictionary.ui[entry.group], "Unknown group: " + entry.group);
    const copy = dictionary.api[entry.id];
    sameKeys(copy, ["description", "requirements", "methods"], entry.id);
    sameKeys(
      copy.methods,
      entry.methods.map((method) => method.id),
      entry.id,
    );
  }
}

const declarations = new Map();

function remember(name, node, source) {
  if (!declarations.has(name)) {
    declarations.set(name, []);
  }
  declarations.get(name).push({ node, source });
}

async function scan(directory) {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, item.name);
    if (item.isDirectory()) {
      await scan(path);
      continue;
    }
    if (!item.name.endsWith(".ts")) {
      continue;
    }
    const source = ts.createSourceFile(
      path,
      await readFile(path, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    for (const node of source.statements) {
      const exported = node.modifiers?.some(
        (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
      );
      if (ts.isClassDeclaration(node) && node.name) {
        remember(node.name.text, node, source);
      } else if (
        exported &&
        (ts.isFunctionDeclaration(node) ||
          ts.isInterfaceDeclaration(node) ||
          ts.isTypeAliasDeclaration(node) ||
          ts.isEnumDeclaration(node)) &&
        node.name
      ) {
        remember(node.name.text, node, source);
      } else if (exported && ts.isVariableStatement(node)) {
        for (const declaration of node.declarationList.declarations) {
          if (ts.isIdentifier(declaration.name)) {
            remember(declaration.name.text, declaration, source);
          }
        }
      }
    }
  }
}

await scan(join(root, "packages", "sdk", "src"));
await scan(join(root, "packages", "protocol", "src"));

function declaration(name) {
  const matches = declarations.get(name) ?? [];
  assert.equal(matches.length, 1, "Missing or ambiguous API declaration: " + name);
  return matches[0];
}

function publicMember(record, name) {
  const member = record.node.members?.find((node) =>
    name === "constructor"
      ? ts.isConstructorDeclaration(node)
      : node.name?.getText(record.source) === name,
  );
  if (member) {
    assert.ok(
      !member.modifiers?.some(
        (modifier) =>
          modifier.kind === ts.SyntaxKind.PrivateKeyword ||
          (modifier.kind === ts.SyntaxKind.ProtectedKeyword &&
            !/^on(Load|Enable|Disable)$/.test(name)),
      ),
      "Non-public API: " + name,
    );
    assert.ok(
      !ts.getJSDocTags(member).some((tag) => tag.tagName.text === "internal"),
      "Internal API: " + name,
    );
    return { node: member, source: record.source };
  }
  const base = record.node.heritageClauses
    ?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword)
    ?.types[0]?.expression.getText(record.source);
  if (base) {
    return publicMember(declaration(base), name);
  }
  throw new Error("Missing API member: " + name);
}

function parameters(node, source) {
  return node.parameters
    .map((parameter) =>
      parameter.getText(source).replace(/^(private|public|protected)\s+(readonly\s+)?/, ""),
    )
    .join(", ");
}

function callSignature(name, node, source, isConstructor = false) {
  const generic = node.typeParameters?.length
    ? "<" + node.typeParameters.map((parameter) => parameter.getText(source)).join(", ") + ">"
    : "";
  const result = node.type ? ": " + node.type.getText(source) : "";
  return (
    (isConstructor ? "new " : "") + name + generic + "(" + parameters(node, source) + ")" + result
  );
}

function callableDetails(node, source, constructorOwner) {
  const callable = Array.isArray(node.parameters);
  const docs = ts.getJSDocTags(node);
  const docComment = (tag) => (typeof tag.comment === "string" ? tag.comment.trim() : "");
  const throws = docs
    .filter((tag) => ["throws", "exception"].includes(tag.tagName.text))
    .map((tag) =>
      tag
        .getText(source)
        .replace(/^@(throws|exception)\s*/, "")
        .trim(),
    )
    .filter(Boolean);
  const descriptions = (node.jsDoc ?? [])
    .flatMap((doc) => (typeof doc.comment === "string" ? [doc.comment.trim()] : []))
    .filter(Boolean);
  const explicitThrows = [];
  function visit(child) {
    if (ts.isFunctionLike(child)) return;
    if (ts.isThrowStatement(child) && child.expression) {
      const expression = child.expression;
      if (
        ts.isNewExpression(expression) &&
        expression.arguments?.length &&
        ts.isStringLiteral(expression.arguments[0])
      ) {
        explicitThrows.push(
          expression.expression.getText(source) + ": " + expression.arguments[0].text,
        );
      }
    }
    ts.forEachChild(child, visit);
  }
  if (callable && node.body) ts.forEachChild(node.body, visit);
  return {
    description: descriptions.join("\n"),
    explicitThrows: [...new Set(explicitThrows)],
    kind: callable ? (constructorOwner ? "constructor" : "callable") : "declaration",
    parameters: callable
      ? node.parameters.map((parameter) => ({
          name: parameter.name.getText(source),
          type: parameter.type?.getText(source) ?? null,
          optional: Boolean(parameter.questionToken || parameter.initializer),
          rest: Boolean(parameter.dotDotDotToken),
          defaultValue: parameter.initializer?.getText(source) ?? null,
          description: docs
            .filter(ts.isJSDocParameterTag)
            .filter((tag) => tag.name.getText(source) === parameter.name.getText(source))
            .map(docComment)
            .filter(Boolean)
            .join("\n"),
        }))
      : [],
    returnType: constructorOwner ?? (callable ? (node.type?.getText(source) ?? null) : null),
    returnDescription: docs.filter(ts.isJSDocReturnTag).map(docComment).filter(Boolean).join("\n"),
    throws,
  };
}

function resolveSymbol(symbol) {
  const [owner, ...members] = symbol.split(".");
  let record = declaration(owner);
  const sources = new Set([relative(root, record.source.fileName).replaceAll("\\", "/")]);
  if (members.length) {
    const name = members[0];
    record = publicMember(record, name);
    sources.add(relative(root, record.source.fileName).replaceAll("\\", "/"));
    let node = record.node;
    if (members.length === 2) {
      assert.ok(
        ts.isPropertyDeclaration(node) &&
          node.initializer &&
          ts.isObjectLiteralExpression(node.initializer),
        symbol,
      );
      const property = node.initializer.properties.find(
        (item) => item.name?.getText(record.source) === members[1],
      );
      assert.ok(
        property && ts.isPropertyAssignment(property) && ts.isArrowFunction(property.initializer),
        symbol,
      );
      node = property.initializer;
    }
    assert.ok(node.parameters, "Not a callable member: " + symbol);
    const label = name === "constructor" ? owner : symbol;
    const protectedMember = node.modifiers?.some(
      (modifier) => modifier.kind === ts.SyntaxKind.ProtectedKeyword,
    );
    const signature = callSignature(label, node, record.source, name === "constructor");
    return {
      symbol,
      signature: (protectedMember ? "protected " : "") + signature,
      sources: [...sources],
      ...callableDetails(node, record.source, name === "constructor" ? owner : undefined),
    };
  }

  const { node, source } = record;
  let signature;
  if (ts.isFunctionDeclaration(node)) {
    signature = callSignature(owner, node, source);
  } else if (ts.isClassDeclaration(node)) {
    const constructor = publicMember(record, "constructor");
    sources.add(relative(root, constructor.source.fileName).replaceAll("\\", "/"));
    signature = callSignature(owner, constructor.node, constructor.source, true);
    return {
      symbol,
      signature,
      sources: [...sources],
      ...callableDetails(constructor.node, constructor.source, owner),
    };
  } else {
    signature = node.getText(source).replace(/^export\s+/, "");
  }
  return { symbol, signature, sources: [...sources], ...callableDetails(node, source) };
}

const generated = await Promise.all(
  index.map(async (entry) => {
    const example = (
      await readFile(join(web, "content", "snippets", entry.id + ".txt"), "utf8")
    ).trimEnd();
    const methods = entry.methods.map((method) => {
      const resolved = method.symbols.map(resolveSymbol);
      return {
        id: method.id,
        signature: resolved.map((item) => item.signature).join("\n"),
        sources: [...new Set(resolved.flatMap((item) => item.sources))],
        symbols: resolved.map((item) => {
          const parts = item.symbol.split(".");
          const member = parts.length > 2 ? parts.slice(1).join(".") : parts.at(-1);
          const needle = member === "constructor" ? "new " + parts[0] + "(" : member + "(";
          return { ...item, exampleMatched: example.includes(needle) };
        }),
      };
    });
    return {
      id: entry.id,
      group: entry.group,
      title: entry.title,
      methods,
      sources: [...new Set(methods.flatMap((method) => method.sources))],
      example,
    };
  }),
);

for (const entry of generated) {
  for (const method of entry.methods) {
    assert.ok(method.symbols.length > 0, "Empty API group: " + method.id);
    for (const symbol of method.symbols) {
      assert.ok(symbol.signature.trim() && symbol.sources.length, symbol.symbol);
      assert.ok(["callable", "constructor", "declaration"].includes(symbol.kind), symbol.symbol);
      assert.ok(
        symbol.parameters.every((parameter) => parameter.name.length > 0),
        symbol.symbol,
      );
    }
  }
}

const output = join(web, "generated");
await mkdir(output, { recursive: true });
await writeFile(join(output, "api.json"), JSON.stringify(generated, null, 2) + "\n");
console.log(
  "Generated " +
    generated.length +
    " API entries from TypeScript; verified five locale dictionaries.",
);
