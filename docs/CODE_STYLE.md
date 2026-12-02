# Code style

- Use explicit public/private/protected modifiers on class members.
- Use PascalCase for classes and types, camelCase for functions and variables.
- Use braces for all control flow; never compress multiple statements onto one line.
- Group imports: Node built-ins, external dependencies, local modules.
- Keep index.ts as an export surface. Separate schemas, DTOs, errors and implementation by responsibility.
- Use descriptive identifiers, explicit return types on public APIs, and readonly where applicable.
- Comments explain contracts, invariants and non-obvious decisions; do not narrate syntax.
- Avoid empty abstractions and gratuitous classes.
- Run Prettier, ESLint, typecheck and tests before declaring a change verified.

- Website: use `@/` imports for local modules, stable translation keys and separate locale JSON. Derive API signatures from TypeScript declarations; do not duplicate them in UI content. Node runtime packages retain their NodeNext-compatible import paths.
