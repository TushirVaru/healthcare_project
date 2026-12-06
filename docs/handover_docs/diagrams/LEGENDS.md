# System Diagrams — Cumulative Legend Reference

A consolidated reference of every symbol, connector, stereotype, and cardinality notation used across the seven Mermaid diagrams in `docs/diagrams/`.

---

## Diagram Index

| # | Diagram | Notation Type | Scope |
|---|---|---|---|
| 1 | [System Architecture Diagram](./01_architecture.md) | Flowchart (`TB`) | Flutter clients, Fastify backend layers, shared validation package, database, file storage, and external services |
| 2 | [System Workflow Diagrams](./02_workflow.md) | Flowchart (`TD`) | Account creation & first login, patient assignment, checkup visit & uploads, password change |
| 3 | [Use Case Diagram](./03_use_case.md) | Flowchart (`LR`) | `AccessLevel` user classes and implemented system use cases |
| 4 | [Sequence Diagrams](./04_sequence.md) | Sequence Diagram | Time-ordered API request/response flows and error paths |
| 5 | [Data Flow Diagrams (Level 0 and Level 1)](./05_data_flow.md) | Flowchart (`LR`) | External entities, processes (`0.0`, `1.0`–`6.0`), data stores, and labeled data flows |
| 6 | [Entity-Relationship (ER) Diagram](./06_er_diagram.md) | ER Diagram | PostgreSQL tables, key constraints, and table relationships |
| 7 | [Class Diagram](./07_class_diagram.md) | Class Diagram | Backend modules, storage/errors, and Flutter client services and models |

---

## Unified Quick Reference (By Symbol Category)

Because Mermaid reuses certain shapes and arrows across diagram types, the table below groups all symbols by visual category and notes which diagram(s) assign each meaning.

### 1. Nodes, Containers, and Boundaries

| Symbol | Meaning | Used In |
|---|---|---|
| Rectangle (`[...]`) | Process step or action performed by a role or server | [Workflow](./02_workflow.md) |
| Rectangle (`[...]`) | External entity or external service | [Data Flow](./05_data_flow.md) |
| Stadium / Rounded oval (`([...])`) | System use case implemented in Flutter screens and backend routes | [Use Case](./03_use_case.md) |
| Stadium / Rounded oval (`([...])`) | System process (`0.0` at Level 0, `1.0`–`6.0` at Level 1) | [Data Flow](./05_data_flow.md) |
| Diamond (`{...}`) | Decision or validation branch | [Workflow](./02_workflow.md) |
| Cylinder (`[(...)]`) | Persistent or local data store | [Architecture](./01_architecture.md) |
| Cylinder (`[(...)]`) | Persistent database table, file store, or local client cache | [Data Flow](./05_data_flow.md) |
| Subgraph (`subgraph` / `[...]`) | Logical deployment or architectural boundary | [Architecture](./01_architecture.md) |
| Subgraph (`subgraph`) | Swimlane identifying the actor or system boundary | [Workflow](./02_workflow.md) |
| `Actor: ...` | User class defined by `AccessLevel` (`10`, `20`, `30`, `40`) | [Use Case](./03_use_case.md) |

### 2. Connectors and Relationship Arrows

| Symbol | Meaning | Used In |
|---|---|---|
| Solid arrow (`-->`) | Runtime network, database, file, or subprocess communication | [Architecture](./01_architecture.md) |
| Solid arrow (`-->`) | Actor initiates or accesses use case | [Use Case](./03_use_case.md) |
| Solid arrow (`-->`) | Composition or held reference | [Class](./07_class_diagram.md) |
| Arrow (`-->` / `<-->`) | Directed or bidirectional data flow labeled with code field/DTO names | [Data Flow](./05_data_flow.md) |
| Dashed arrow (`-.->`) | Build-time and runtime workspace package import | [Architecture](./01_architecture.md) |
| Dashed arrow (`..>`) | Dependency or returned/constructed type | [Class](./07_class_diagram.md) |
| Solid arrow (`->>`) | Request or command sent to target participant | [Sequence](./04_sequence.md) |
| Dashed arrow (`-->>`) | Response or error returned to caller | [Sequence](./04_sequence.md) |
| Inheritance (`<\|--`) | Inheritance (`extends`) | [Class](./07_class_diagram.md) |
| Realization (`<\|..`) | Interface implementation (`implements`) | [Class](./07_class_diagram.md) |

### 3. Stereotypes and Control Flow Blocks

| Symbol | Meaning | Used In |
|---|---|---|
| Dashed `<<include>>` | Mandatory sub-step executed by the base use case | [Use Case](./03_use_case.md) |
| Dashed `<<extend>>` | Conditional sub-step executed when a condition applies | [Use Case](./03_use_case.md) |
| `<<interface>>` | TypeScript interface or abstract Dart interface | [Class](./07_class_diagram.md) |
| `<<type>>` | TypeScript type alias | [Class](./07_class_diagram.md) |
| `alt` / `else` | Conditional success and error execution paths | [Sequence](./04_sequence.md) |
| `loop` | Repeated step per recording or attachment | [Sequence](./04_sequence.md) |

### 4. Database Keys and ER Cardinality

| Symbol | Meaning | Used In |
|---|---|---|
| `PK` | Primary key column | [ER Diagram](./06_er_diagram.md) |
| `FK` | Foreign key column referencing another row | [ER Diagram](./06_er_diagram.md) |
| `UK` | Unique key column | [ER Diagram](./06_er_diagram.md) |
| `\|\|--o{` | One (mandatory) to zero-or-many relationship | [ER Diagram](./06_er_diagram.md) |
| `\|o--o{` | Zero-or-one (optional) to zero-or-many relationship | [ER Diagram](./06_er_diagram.md) |
| `\|o--o\|` | Zero-or-one to zero-or-one self-reference | [ER Diagram](./06_er_diagram.md) |

---

## Per-Diagram Legends

### 1. System Architecture ([01_architecture.md](./01_architecture.md))

| Symbol | Meaning |
|---|---|
| Solid arrow (`-->`) | Runtime network, database, file, or subprocess communication |
| Dashed arrow (`-.->`) | Build-time and runtime workspace package import |
| Cylinder (`[(...)]`) | Persistent or local data store |
| Subgraph (`[...]`) | Logical deployment or architectural boundary |

### 2. System Workflows ([02_workflow.md](./02_workflow.md))

| Symbol | Meaning |
|---|---|
| Rectangle (`[...]`) | Process step or action performed by a role or server |
| Diamond (`{...}`) | Decision or validation branch |
| Subgraph (`subgraph`) | Swimlane identifying the actor or system boundary |

### 3. Use Case ([03_use_case.md](./03_use_case.md))

| Symbol | Meaning |
|---|---|
| `Actor: ...` | User class defined by `AccessLevel` (`10`, `20`, `30`, `40`) |
| Rounded oval (`([...])`) | System use case implemented in Flutter screens and backend routes |
| Solid arrow (`-->`) | Actor initiates or accesses use case |
| Dashed `<<include>>` | Mandatory sub-step executed by the base use case |
| Dashed `<<extend>>` | Conditional sub-step executed when a condition applies |

### 4. Sequence Diagrams ([04_sequence.md](./04_sequence.md))

| Symbol | Meaning |
|---|---|
| Solid arrow (`->>`) | Request or command sent to target participant |
| Dashed arrow (`-->>`) | Response or error returned to caller |
| `alt` / `else` | Conditional success and error execution paths |
| `loop` | Repeated step per recording or attachment |

### 5. Data Flow Diagrams ([05_data_flow.md](./05_data_flow.md))

| Symbol | Meaning |
|---|---|
| Rectangle (`[...]`) | External entity or external service |
| Stadium (`([...])`) | System process (`0.0` at Level 0, `1.0`–`6.0` at Level 1) |
| Cylinder (`[(...)]`) | Persistent database table, file store, or local client cache |
| Arrow (`-->` / `<-->`) | Directed or bidirectional data flow labeled with code field/DTO names |

### 6. Entity-Relationship Diagram ([06_er_diagram.md](./06_er_diagram.md))

| Symbol | Meaning |
|---|---|
| `PK` | Primary key column |
| `FK` | Foreign key column referencing another row |
| `UK` | Unique key column |
| `\|\|--o{` | One (mandatory) to zero-or-many relationship |
| `\|o--o{` | Zero-or-one (optional) to zero-or-many relationship |
| `\|o--o\|` | Zero-or-one to zero-or-one self-reference |

### 7. Class Diagram ([07_class_diagram.md](./07_class_diagram.md))

| Symbol | Meaning |
|---|---|
| `<\|--` | Inheritance (`extends`) |
| `<\|..` | Interface implementation (`implements`) |
| `-->` | Composition or held reference |
| `..>` | Dependency or returned/constructed type |
| `<<interface>>` | TypeScript interface or abstract Dart interface |
| `<<type>>` | TypeScript type alias |
