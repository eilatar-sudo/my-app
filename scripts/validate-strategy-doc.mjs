import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";
import { buildSchema, validateSchema } from "graphql";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";

const path = process.argv[2];
if (!path) {
  throw new Error("usage: validate-strategy-doc.mjs <markdown-path>");
}

const markdown = await readFile(path, "utf8");

function fencedBlocks(language) {
  const expression = new RegExp(
    `^\\\`\\\`\\\`${language}\\n([\\s\\S]*?)^\\\`\\\`\\\`$`,
    "gm",
  );
  return [...markdown.matchAll(expression)].map((match) => match[1]);
}

async function validateTypeScript(source) {
  const directory = await mkdtemp(join(tmpdir(), "strategy-contracts-"));
  const fileName = join(directory, "contracts.ts");
  try {
    await writeFile(fileName, source, "utf8");
    const compiler = spawnSync(
      join(process.cwd(), "node_modules", ".bin", "tsc"),
      [
        fileName,
        "--strict",
        "--noEmit",
        "--skipLibCheck",
        "--target",
        "ES2022",
      ],
      { encoding: "utf8" },
    );
    if (compiler.status !== 0) {
      throw new Error(
        `TypeScript validation failed:\n${compiler.stdout}${compiler.stderr}`,
      );
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function tableBody(ddl, tableName) {
  const match = ddl.match(
    new RegExp(`CREATE TABLE ${tableName} \\(([\\s\\S]*?)\\n\\);`),
  );
  if (!match) {
    throw new Error(`could not isolate CREATE TABLE ${tableName}`);
  }
  return match[1];
}

const fenceCount = markdown.match(/^```/gm)?.length ?? 0;
if (fenceCount % 2 !== 0) {
  throw new Error(`unbalanced Markdown fences: ${fenceCount}`);
}

let sectionCount = 0;
for (let section = 1; section <= 21; section += 1) {
  if (!markdown.includes(`## ${section}.`)) {
    throw new Error(`missing required section ${section}`);
  }
  sectionCount += 1;
}

for (const requiredStatement of [
  "FULL SCAN REJECTED",
  "account_id",
  "UNKNOWN_EFFECT",
  "99.99%",
  "procedural memory",
  "HNSW",
  "ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD",
  "NOT_ACKNOWLEDGED_ACKNOWLEDGEMENT_CANNOT_HOLD",
  "HOLD_ACKNOWLEDGED_RECEIPT",
  "ACK_HELD_HOLD_PERCEIVED",
  "NOT_ACK_HELD_HOLD_CANNOT_PERCEIVE",
  "PERCEIVE_ACK_HELD_HOLD",
  "does not open another nested expiry",
]) {
  if (!markdown.includes(requiredStatement)) {
    throw new Error(`missing required strategy statement: ${requiredStatement}`);
  }
}

const typeScriptBlocks = fencedBlocks("ts");
const sqlBlocks = fencedBlocks("sql");
const graphQLBlocks = fencedBlocks("graphql");
if (typeScriptBlocks.length < 2 || sqlBlocks.length < 2) {
  throw new Error("expected multiple TypeScript and SQL contract blocks");
}
if (graphQLBlocks.length !== 1) {
  throw new Error(`expected one GraphQL block, found ${graphQLBlocks.length}`);
}

await validateTypeScript(typeScriptBlocks.join("\n\n"));

const schema = buildSchema(graphQLBlocks[0]);
const graphQLErrors = validateSchema(schema);
if (graphQLErrors.length > 0) {
  throw new Error(
    `GraphQL validation failed:\n${graphQLErrors
      .map((error) => error.message)
      .join("\n")}`,
  );
}

const queryType = schema.getQueryType();
const mutationType = schema.getMutationType();
if (!queryType || !mutationType) {
  throw new Error("GraphQL schema is missing Query or Mutation");
}
const queryNames = Object.keys(queryType.getFields());
const mutationNames = Object.keys(mutationType.getFields());
const expectedQueries = [
  "admittedCountCardSynopsis",
  "admittedCountCardRollup",
  "admittedCountCardProjection",
  "admittedCountCardSynopsisAudit",
];
const expectedMutations = [
  "projectAdmittedCountCard",
  "publishAdmittedCountCardSynopsis",
  "rejectAdmittedCountBoardScan",
  "rejectAdmittedCountSecondReader",
  "approveAdmittedCountCardSynopsisProfile",
  "openAdmittedCountCardSynopsisSession",
];
if (
  queryNames.length !== expectedQueries.length ||
  expectedQueries.some((name) => !queryNames.includes(name))
) {
  throw new Error(`unexpected queries: ${queryNames.join(", ")}`);
}
if (
  mutationNames.length !== expectedMutations.length ||
  expectedMutations.some((name) => !mutationNames.includes(name))
) {
  throw new Error(`unexpected mutations: ${mutationNames.join(", ")}`);
}
for (const name of [...queryNames, ...mutationNames]) {
  const field =
    queryType.getFields()[name] ?? mutationType.getFields()[name];
  if (!field.args.some((argument) => argument.name === "accountId")) {
    throw new Error(`${name} is missing accountId`);
  }
}

const synopsisFields = Object.keys(
  schema.getType("AdmittedCountCardSynopsis").getFields(),
);
const hiddenGapFields = [
  "projectedCount",
  "sealedCardCount",
  "unprojectedCardCount",
  "publishedAt",
  "watermark",
];
for (const hidden of hiddenGapFields) {
  if (synopsisFields.includes(hidden)) {
    throw new Error(
      `admittedCountCardSynopsis exposes the operator gap as ${hidden}`,
    );
  }
}
const publishArgs = mutationType
  .getFields()
  .publishAdmittedCountCardSynopsis.args.map((argument) => argument.name);
if (publishArgs.join(",") !== "accountId,utcDay") {
  throw new Error(
    `publish mutation gained arguments: ${publishArgs.join(", ")}`,
  );
}
if (markdown.includes("awaiting age") || markdown.includes("that question stays a question")) {
  throw new Error("awaiting freshness must stay the day-counter gap");
}
if (!markdown.includes("unprojected card count") || !markdown.includes("for COMPLETE rows only")) {
  throw new Error("missing the closed awaiting-freshness reading");
}

const ddlBlock = sqlBlocks.find((block) => block.includes("CREATE TYPE accs_bucket"));
const vectorBlock = sqlBlocks.find((block) =>
  block.includes("CREATE TABLE agent_accs_profile_embedding"),
);
if (!ddlBlock || !vectorBlock) {
  throw new Error("could not locate executable SQL schema blocks");
}
if (
  !/CREATE TABLE agent_accs_profile_embedding \(\n\s+account_id/.test(vectorBlock)
) {
  throw new Error("vector schema does not lead with account_id");
}
if (vectorBlock.includes("USING hnsw") || ddlBlock.includes("USING hnsw")) {
  throw new Error("reference schema must not create a cross-tenant HNSW index");
}
if (ddlBlock.includes("context_packet") || ddlBlock.includes("packet_catalog")) {
  throw new Error("synopsis schema must not store a context-packet catalog");
}
if (/\bJOIN\b/.test(ddlBlock) || ddlBlock.includes("RECURSIVE") || ddlBlock.includes("COUNT(")) {
  throw new Error("synopsis schema must not join, recurse, or count card rows");
}
if (!ddlBlock.includes("PRIMARY KEY (account_id, utc_day, bucket)")) {
  throw new Error("columnar segment is missing the tenant-day-bucket primary key");
}

const tableCount = (ddlBlock.match(/CREATE TABLE /g) ?? []).length;
const indexCount = (ddlBlock.match(/CREATE (?:UNIQUE )?INDEX /g) ?? []).length;
if (tableCount < 12) {
  throw new Error(`expected at least 12 relational tables, found ${tableCount}`);
}
if (indexCount < 8) {
  throw new Error(`expected at least 8 tenant access indexes, found ${indexCount}`);
}

for (const tableDefinition of ddlBlock.matchAll(
  /CREATE TABLE ([a-z0-9_]+) \(\n\s+([a-z0-9_]+)/g,
)) {
  if (tableDefinition[2] !== "account_id") {
    throw new Error(`${tableDefinition[1]} does not lead with account_id`);
  }
}
for (const indexDefinition of ddlBlock.matchAll(
  /CREATE (?:UNIQUE )?INDEX ([a-z0-9_]+)[\s\S]*?\(\n\s+([a-z0-9_]+)/g,
)) {
  if (indexDefinition[2] !== "account_id") {
    throw new Error(`${indexDefinition[1]} does not lead with account_id`);
  }
}

for (const hiddenTable of [
  "agent_accs_projection_ledger",
  "agent_accs_day_column",
  "agent_accs_synopsis",
]) {
  const body = tableBody(ddlBlock, hiddenTable);
  if (
    body.includes("reader_principal_id") ||
    /(?<!inlines_)fact_body/.test(body)
  ) {
    throw new Error(`${hiddenTable} publishes a reader or a fact body`);
  }
}
if (tableBody(ddlBlock, "agent_accs_synopsis").includes("consumer_principal_id")) {
  throw new Error("synopsis publishes a consumer list");
}
if (tableBody(ddlBlock, "agent_accs_day_column").includes("consumer_principal_id")) {
  throw new Error("columnar segment is not narrowed to buckets");
}

const database = new PGlite({ extensions: { vector } });
let rejectionChecks = 0;

async function expectRejection(statement, reason) {
  try {
    await database.exec(statement);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes(reason)) {
      throw new Error(
        `${reason} rejected with a different error: ${message}`,
      );
    }
    rejectionChecks += 1;
    return;
  }
  throw new Error(`database accepted invalid operation: ${reason}`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function cardInsert({
  day,
  consumer,
  cardId,
  account = 101,
  reader = "principal:reader-1",
  shape = "ADMITTED",
  inlinesFactBody = false,
  executesTool = false,
  opensNestedExpiry = false,
  packetScanUsed = false,
  ackPromotedToTrust = false,
  attestedKeyKind = "AWAITING_CONFIRMATION",
  accessPath = "POINT_LOOKUP",
}) {
  const shapes = {
    ADMITTED: {
      holdClass: "HOLD_PERCEIVED",
      holdReason: "ACK_HELD_HOLD_PERCEIVED",
      holdRecorded: true,
      next: "PERCEIVE_ACK_HELD_HOLD",
      ackClass: "ACK_HELD",
      ackReason: "ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD",
      ackRecorded: true,
      effect: "ACKED",
    },
    REFUSED: {
      holdClass: "NOT_HOLD_PERCEIVED",
      holdReason: "NOT_ACK_HELD_HOLD_CANNOT_PERCEIVE",
      holdRecorded: false,
      next: "STOP_ACK_HOLD_CARD",
      ackClass: "NOT_ACK_HELD",
      ackReason: "NOT_ACKNOWLEDGED_ACKNOWLEDGEMENT_CANNOT_HOLD",
      ackRecorded: false,
      effect: "ACKED",
    },
    OMITTED: {
      holdClass: "NOT_HOLD_PERCEIVED",
      holdReason: "NOT_ACK_HELD_HOLD_CANNOT_PERCEIVE",
      holdRecorded: false,
      next: "OMIT_ACK_HOLD_CARD",
      ackClass: "NOT_ACK_HELD",
      ackReason: "NOT_ACKNOWLEDGED_ACKNOWLEDGEMENT_CANNOT_HOLD",
      ackRecorded: false,
      effect: "UNKNOWN_EFFECT",
    },
  };
  const picked = shapes[shape];
  const flag = (value) => (value ? "TRUE" : "FALSE");
  return `
    INSERT INTO agent_accs_sealed_card (
      account_id, utc_day, consumer_principal_id, ack_hold_card_id,
      reader_principal_id, source_plane, hold_card_class, hold_card_reason,
      hold_card_recorded, trusted_next_action, ack_hold_class, ack_hold_reason,
      ack_hold_recorded, effect_observation, attested_key_kind, body_visibility,
      access_path, inlines_fact_body, executes_tool, opens_nested_expiry,
      packet_scan_used, ack_promoted_to_trust, sealed_at, created_at
    ) VALUES (
      ${account}, DATE '${day}', '${consumer}', '${cardId}',
      '${reader}', 'ack-hold-card', '${picked.holdClass}', '${picked.holdReason}',
      ${flag(picked.holdRecorded)}, '${picked.next}', '${picked.ackClass}',
      '${picked.ackReason}', ${flag(picked.ackRecorded)}, '${picked.effect}',
      '${attestedKeyKind}', 'OMITTED', '${accessPath}',
      ${flag(inlinesFactBody)}, ${flag(executesTool)}, ${flag(opensNestedExpiry)},
      ${flag(packetScanUsed)}, ${flag(ackPromotedToTrust)},
      TIMESTAMPTZ '2026-10-26 00:00:00+00', TIMESTAMPTZ '2026-10-26 00:00:00+00'
    );
  `;
}

try {
  await database.exec("CREATE EXTENSION IF NOT EXISTS vector;");
  await database.exec(ddlBlock);
  await database.exec(vectorBlock);
  await database.exec("SELECT set_config('app.account_id', '101', false);");
  await expectRejection(
    cardInsert({
      day: "2026-10-26",
      consumer: "principal:consumer-other-tenant",
      cardId: "40000000-0000-0000-0000-000000000901",
      account: 202,
    }),
    "TENANT SCOPE REJECTED",
  );
  const crossTenantCard = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_sealed_card WHERE account_id = 202",
  );
  const crossTenantCounter = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_day_counter WHERE account_id = 202",
  );
  assert(
    Number(crossTenantCard.rows[0]?.n) === 0 &&
      Number(crossTenantCounter.rows[0]?.n) === 0,
    `cross-tenant seal wrote neighbor state: cards ${crossTenantCard.rows[0]?.n}, counters ${crossTenantCounter.rows[0]?.n}`,
  );

  const profile = (id, hash, maxCards, budget) => `
    INSERT INTO agent_accs_profile (
      account_id, profile_id, profile_version, status, definition_hash,
      max_cards_per_day, budget_project_units, synopsis_steward_a,
      synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
    ) VALUES (
      101, '${id}', 1, 'DRAFT', '${hash}',
      ${maxCards}, ${budget}, 'principal:accs-a', 'principal:accs-b',
      'procedure:fold-admitted-count-card-day',
      '30000000-0000-0000-0000-000000000001',
      TIMESTAMPTZ '2026-10-26 00:00:00+00', NULL
    );
  `;

  await database.exec(`
    INSERT INTO agent_accs_authorization_evidence (
      account_id, evidence_id, principal_id, evidence_digest, created_at
    ) VALUES (
      101, '30000000-0000-0000-0000-000000000001', 'principal:operator',
      repeat('b', 32), TIMESTAMPTZ '2026-10-26 00:00:00+00'
    );
    ${profile("10000000-0000-0000-0000-000000000001", "a".repeat(32), 100, 10)}
    ${profile("10000000-0000-0000-0000-000000000002", "c".repeat(32), 1, 5)}
    ${profile("10000000-0000-0000-0000-000000000003", "d".repeat(32), 100, 1)}
  `);

  await database.exec(`
    SELECT approve_agent_accs_profile(
      101, '10000000-0000-0000-0000-000000000001', 1, '${"a".repeat(32)}'
    );
    SELECT approve_agent_accs_profile(
      101, '10000000-0000-0000-0000-000000000002', 1, '${"c".repeat(32)}'
    );
    SELECT approve_agent_accs_profile(
      101, '10000000-0000-0000-0000-000000000003', 1, '${"d".repeat(32)}'
    );
    SELECT open_agent_accs_session(
      101, '20000000-0000-0000-0000-000000000001',
      '10000000-0000-0000-0000-000000000001', 1, 'principal:operator'
    );
    SELECT open_agent_accs_session(
      101, '20000000-0000-0000-0000-000000000002',
      '10000000-0000-0000-0000-000000000002', 1, 'principal:operator'
    );
    SELECT open_agent_accs_session(
      101, '20000000-0000-0000-0000-000000000003',
      '10000000-0000-0000-0000-000000000003', 1, 'principal:operator'
    );
  `);

  await database.exec(`
    ${cardInsert({ day: "2026-10-26", consumer: "principal:consumer-admitted-1", cardId: "40000000-0000-0000-0000-000000000001" })}
    ${cardInsert({ day: "2026-10-26", consumer: "principal:consumer-admitted-2", cardId: "40000000-0000-0000-0000-000000000002" })}
    ${cardInsert({ day: "2026-10-26", consumer: "principal:consumer-refused", cardId: "40000000-0000-0000-0000-000000000003", shape: "REFUSED" })}
    ${cardInsert({ day: "2026-10-26", consumer: "principal:consumer-omitted", cardId: "40000000-0000-0000-0000-000000000004", shape: "OMITTED" })}
    ${cardInsert({ day: "2026-10-27", consumer: "principal:consumer-await", cardId: "40000000-0000-0000-0000-000000000005" })}
    ${cardInsert({ day: "2026-10-20", consumer: "principal:consumer-over-1", cardId: "40000000-0000-0000-0000-000000000006" })}
    ${cardInsert({ day: "2026-10-20", consumer: "principal:consumer-over-2", cardId: "40000000-0000-0000-0000-000000000007" })}
    ${cardInsert({ day: "2026-10-21", consumer: "principal:consumer-budget-1", cardId: "40000000-0000-0000-0000-000000000008" })}
    ${cardInsert({ day: "2026-10-21", consumer: "principal:consumer-budget-2", cardId: "40000000-0000-0000-0000-000000000009" })}
    ${cardInsert({
      day: "2026-10-28",
      consumer: "principal:consumer-collision",
      cardId: "40000000-0000-0000-0000-000000000010",
      reader: "principal:accs-a",
    })}
  `);

  const project = (session, day, consumer) =>
    `SELECT project_agent_accs_card(101, '${session}', DATE '${day}', '${consumer}') AS bucket;`;

  const happyProjects = await database.exec(`
    ${project("20000000-0000-0000-0000-000000000001", "2026-10-26", "principal:consumer-admitted-1")}
    ${project("20000000-0000-0000-0000-000000000001", "2026-10-26", "principal:consumer-admitted-2")}
    ${project("20000000-0000-0000-0000-000000000001", "2026-10-26", "principal:consumer-refused")}
    ${project("20000000-0000-0000-0000-000000000001", "2026-10-26", "principal:consumer-omitted")}
    ${project("20000000-0000-0000-0000-000000000001", "2026-10-26", "principal:consumer-admitted-1")}
  `);
  const buckets = happyProjects.map((result) => result.rows[0]?.bucket);
  assert(
    buckets.join(",") === "ADMITTED,ADMITTED,REFUSED,OMITTED,ADMITTED",
    `happy projection buckets mismatch: ${buckets.join(",")}`,
  );

  const consumed = await database.query(
    "SELECT consumed_project_units FROM agent_accs_session WHERE account_id = 101 AND session_id = '20000000-0000-0000-0000-000000000001'",
  );
  assert(
    Number(consumed.rows[0]?.consumed_project_units) === 4,
    `replay consumed a second budget unit: ${JSON.stringify(consumed.rows[0])}`,
  );

  const firstDigest = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-10-26',
      'a1000000-0000-0000-0000-000000000001'
    ) AS digest
  `);
  const secondDigest = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-10-26',
      'a1000000-0000-0000-0000-000000000099'
    ) AS digest
  `);
  assert(
    firstDigest.rows[0]?.digest === secondDigest.rows[0]?.digest,
    "complete publish did not replay the same digest",
  );

  const happy = await database.query(`
    SELECT admitted_tally, refused_tally, omitted_tally, sealed_card_count,
           completeness, synopsis_class, trusted_next_action, second_reader_granted,
           inlines_fact_body, executes_tool, opens_nested_expiry, body_visibility,
           digest = accs_synopsis_digest(
             account_id, utc_day, profile_id, profile_version, completeness,
             admitted_tally, refused_tally, omitted_tally, sealed_card_count
           ) AS digest_matches
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-26'
  `);
  const happyRow = happy.rows[0];
  assert(
    Number(happyRow?.admitted_tally) === 2 &&
      Number(happyRow?.refused_tally) === 1 &&
      Number(happyRow?.omitted_tally) === 1 &&
      Number(happyRow?.sealed_card_count) === 4 &&
      happyRow?.completeness === "COMPLETE" &&
      happyRow?.synopsis_class === "PUBLISHED" &&
      happyRow?.trusted_next_action === "READ_CARD_DAY_SYNOPSIS" &&
      happyRow?.second_reader_granted === false &&
      happyRow?.inlines_fact_body === false &&
      happyRow?.executes_tool === false &&
      happyRow?.opens_nested_expiry === false &&
      happyRow?.body_visibility === "OMITTED" &&
      happyRow?.digest_matches === true,
    `happy synopsis mismatch: ${JSON.stringify(happyRow)}`,
  );

  const rollup = await database.query(`
    SELECT bucket, tally
    FROM read_agent_accs_rollup(101, DATE '2026-10-26')
    ORDER BY bucket
  `);
  assert(
    rollup.rows.map((row) => `${row.bucket}:${Number(row.tally)}`).join(",") ===
      "ADMITTED:2,REFUSED:1,OMITTED:1",
    `rollup mismatch: ${JSON.stringify(rollup.rows)}`,
  );

  const emptyDigest = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-10-01',
      'a1000000-0000-0000-0000-000000000002'
    ) AS digest
  `);
  const empty = await database.query(`
    SELECT admitted_tally, refused_tally, omitted_tally, completeness
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-01'
  `);
  assert(
    Number(empty.rows[0]?.admitted_tally) === 0 &&
      Number(empty.rows[0]?.refused_tally) === 0 &&
      Number(empty.rows[0]?.omitted_tally) === 0 &&
      empty.rows[0]?.completeness === "COMPLETE" &&
      typeof emptyDigest.rows[0]?.digest === "string",
    `empty day mismatch: ${JSON.stringify(empty.rows[0])}`,
  );

  await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-10-27',
      'a1000000-0000-0000-0000-000000000003'
    )
  `);
  const awaiting = await database.query(`
    SELECT completeness, admitted_tally, trusted_next_action, projected_count
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-27'
  `);
  const awaitingGap = await database.query(`
    SELECT sealed_card_count - projected_count AS gap
    FROM agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-10-27'
  `);
  assert(
    awaiting.rows[0]?.completeness === "AWAITING_PROJECTION" &&
      awaiting.rows[0]?.admitted_tally === null &&
      awaiting.rows[0]?.trusted_next_action === "AWAIT_CARD_PROJECTION" &&
      Number(awaiting.rows[0]?.projected_count) === 0 &&
      Number(awaitingGap.rows[0]?.gap) === 1,
    `awaiting synopsis mismatch: ${JSON.stringify({
      awaiting: awaiting.rows[0],
      gap: awaitingGap.rows[0],
    })}`,
  );
  const hiddenPartial = await database.query(
    "SELECT count(*)::int AS n FROM read_agent_accs_rollup(101, DATE '2026-10-27')",
  );
  assert(Number(hiddenPartial.rows[0]?.n) === 0, "awaiting day leaked a rollup");

  await database.query(
    project(
      "20000000-0000-0000-0000-000000000001",
      "2026-10-27",
      "principal:consumer-await",
    ),
  );
  const staleSnapshot = await database.query(`
    SELECT completeness, admitted_tally, projected_count
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-27'
  `);
  const liveGap = await database.query(`
    SELECT projected_count, sealed_card_count - projected_count AS gap
    FROM agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-10-27'
  `);
  const stillHidden = await database.query(
    "SELECT count(*)::int AS n FROM read_agent_accs_rollup(101, DATE '2026-10-27')",
  );
  assert(
    staleSnapshot.rows[0]?.completeness === "AWAITING_PROJECTION" &&
      staleSnapshot.rows[0]?.admitted_tally === null &&
      Number(staleSnapshot.rows[0]?.projected_count) === 0 &&
      Number(liveGap.rows[0]?.projected_count) === 1 &&
      Number(liveGap.rows[0]?.gap) === 0 &&
      Number(stillHidden.rows[0]?.n) === 0,
    `live counter gap leaked into the agent snapshot: ${JSON.stringify({
      snapshot: staleSnapshot.rows[0],
      counter: liveGap.rows[0],
      rollup: stillHidden.rows[0],
    })}`,
  );
  await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-10-27',
      'a1000000-0000-0000-0000-000000000003'
    )
  `);
  const closedAwait = await database.query(`
    SELECT admitted_tally, refused_tally, omitted_tally, completeness
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-27'
  `);
  assert(
    Number(closedAwait.rows[0]?.admitted_tally) === 1 &&
      Number(closedAwait.rows[0]?.refused_tally) === 0 &&
      Number(closedAwait.rows[0]?.omitted_tally) === 0 &&
      closedAwait.rows[0]?.completeness === "COMPLETE",
    `closed awaiting day mismatch: ${JSON.stringify(closedAwait.rows[0])}`,
  );

  await database.exec(`
    ${cardInsert({ day: "2026-10-02", consumer: "principal:consumer-gap-1", cardId: "40000000-0000-0000-0000-000000000020" })}
    ${cardInsert({ day: "2026-10-02", consumer: "principal:consumer-gap-2", cardId: "40000000-0000-0000-0000-000000000021" })}
  `);
  const gapDigest = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-10-02',
      'a1000000-0000-0000-0000-000000000020'
    ) AS digest
  `);
  await database.query(
    project(
      "20000000-0000-0000-0000-000000000001",
      "2026-10-02",
      "principal:consumer-gap-1",
    ),
  );
  const gapReplay = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-10-02',
      'a1000000-0000-0000-0000-000000000021'
    ) AS digest
  `);
  const gapSnapshot = await database.query(`
    SELECT completeness, admitted_tally, projected_count
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-02'
  `);
  const gapCounter = await database.query(`
    SELECT projected_count, sealed_card_count - projected_count AS gap
    FROM agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-10-02'
  `);
  const gapRollup = await database.query(
    "SELECT count(*)::int AS n FROM read_agent_accs_rollup(101, DATE '2026-10-02')",
  );
  const gapAudits = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_audit_event
    WHERE account_id = 101
      AND utc_day = DATE '2026-10-02'
      AND event_kind = 'SYNOPSIS_PUBLISHED'
  `);
  assert(
    gapDigest.rows[0]?.digest === gapReplay.rows[0]?.digest &&
      gapSnapshot.rows[0]?.completeness === "AWAITING_PROJECTION" &&
      gapSnapshot.rows[0]?.admitted_tally === null &&
      Number(gapSnapshot.rows[0]?.projected_count) === 0 &&
      Number(gapCounter.rows[0]?.projected_count) === 1 &&
      Number(gapCounter.rows[0]?.gap) === 1 &&
      Number(gapRollup.rows[0]?.n) === 0 &&
      Number(gapAudits.rows[0]?.n) === 1,
    `awaiting republish refreshed the synopsis copy: ${JSON.stringify({
      snapshot: gapSnapshot.rows[0],
      counter: gapCounter.rows[0],
      audits: gapAudits.rows[0],
    })}`,
  );

  const refused = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000002', 1, DATE '2026-10-20',
      'a1000000-0000-0000-0000-000000000004'
    ) AS digest
  `);
  const refusedRow = await database.query(`
    SELECT completeness, admitted_tally, trusted_next_action, sealed_card_count
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-20'
  `);
  assert(
    refusedRow.rows[0]?.completeness === "REFUSED_OVER_BUDGET" &&
      refusedRow.rows[0]?.admitted_tally === null &&
      refusedRow.rows[0]?.trusted_next_action === "STOP_CARD_DAY_SYNOPSIS" &&
      Number(refusedRow.rows[0]?.sealed_card_count) === 2 &&
      typeof refused.rows[0]?.digest === "string",
    `over-budget synopsis mismatch: ${JSON.stringify(refusedRow.rows[0])}`,
  );

  await database.query(
    project(
      "20000000-0000-0000-0000-000000000003",
      "2026-10-21",
      "principal:consumer-budget-1",
    ),
  );
  const budgetColumn = await database.query(`
    SELECT tally FROM agent_accs_day_column
    WHERE account_id = 101 AND utc_day = DATE '2026-10-21' AND bucket = 'ADMITTED'
  `);
  await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000003', 1, DATE '2026-10-21',
      'a1000000-0000-0000-0000-000000000005'
    )
  `);
  const budgetSynopsis = await database.query(`
    SELECT completeness, admitted_tally
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-21'
  `);
  const budgetGap = await database.query(`
    SELECT sealed_card_count - projected_count AS gap
    FROM agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-10-21'
  `);
  assert(
    Number(budgetColumn.rows[0]?.tally) === 1 &&
      budgetSynopsis.rows[0]?.completeness === "AWAITING_PROJECTION" &&
      budgetSynopsis.rows[0]?.admitted_tally === null &&
      Number(budgetGap.rows[0]?.gap) === 1,
    "partial columnar tally was published to the agent read",
  );

  const procedure = await database.query(`
    SELECT engine_executes_instruction, char_length(instruction_digest) AS hash_len
    FROM agent_accs_procedure
    WHERE account_id = 101
  `);
  assert(
    procedure.rows.length === 1 &&
      procedure.rows[0]?.engine_executes_instruction === false &&
      Number(procedure.rows[0]?.hash_len) === 32,
    `procedure memory mismatch: ${JSON.stringify(procedure.rows)}`,
  );
  await expectRejection(
    "DELETE FROM agent_accs_procedure WHERE account_id = 101",
    "PROCEDURE IMMUTABLE",
  );
  await expectRejection(
    "TRUNCATE agent_accs_procedure",
    "PROCEDURE IMMUTABLE",
  );
  await expectRejection(
    `UPDATE agent_accs_procedure
     SET procedure_version = 99
     WHERE account_id = 101`,
    "PROCEDURE IMMUTABLE",
  );
  await expectRejection(
    `UPDATE agent_accs_procedure
     SET account_id = 202
     WHERE account_id = 101`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    UPDATE agent_accs_procedure
    SET instruction_text = instruction_text
    WHERE account_id = 101
  `);
  const procedureKept = await database.query(`
    SELECT count(*)::int AS n, min(procedure_version) AS version
    FROM agent_accs_procedure
    WHERE account_id = 101
  `);
  assert(
    Number(procedureKept.rows[0]?.n) === 1 &&
      Number(procedureKept.rows[0]?.version) === 1,
    `procedure row was removed: ${JSON.stringify(procedureKept.rows[0])}`,
  );

  await expectRejection(
    `UPDATE agent_accs_authorization_evidence
     SET principal_id = 'principal:forged'
     WHERE account_id = 101
       AND evidence_id = '30000000-0000-0000-0000-000000000001'`,
    "EVIDENCE IMMUTABLE",
  );
  await database.exec(`
    CREATE ROLE accs_evidence_writer NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_evidence_writer;
    GRANT SELECT, UPDATE ON agent_accs_authorization_evidence TO accs_evidence_writer;
  `);
  await database.exec("SET ROLE accs_evidence_writer");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      `UPDATE agent_accs_authorization_evidence
       SET principal_id = 'principal:forged'
       WHERE account_id = 101
         AND evidence_id = '30000000-0000-0000-0000-000000000001'`,
      "EVIDENCE IMMUTABLE",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  await database.exec(`
    UPDATE agent_accs_authorization_evidence
    SET evidence_digest = repeat('d', 32)
    WHERE account_id = 101
      AND evidence_id = '30000000-0000-0000-0000-000000000001'
  `);
  const evidenceKept = await database.query(`
    SELECT principal_id, evidence_digest
    FROM agent_accs_authorization_evidence
    WHERE account_id = 101
      AND evidence_id = '30000000-0000-0000-0000-000000000001'
  `);
  const evidenceProfile = await database.query(`
    SELECT status
    FROM agent_accs_profile
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000001'
      AND evidence_id = '30000000-0000-0000-0000-000000000001'
  `);
  const evidenceByPrincipal = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_authorization_evidence
    WHERE account_id = 101 AND principal_id = 'principal:operator'
  `);
  assert(
    evidenceKept.rows[0]?.principal_id === "principal:operator" &&
      evidenceKept.rows[0]?.evidence_digest === "d".repeat(32) &&
      evidenceProfile.rows[0]?.status === "APPROVED" &&
      Number(evidenceByPrincipal.rows[0]?.n) === 1,
    `evidence principal moved: ${JSON.stringify({
      evidence: evidenceKept.rows[0],
      profile: evidenceProfile.rows[0],
      byPrincipal: evidenceByPrincipal.rows[0],
    })}`,
  );

  const projectedEvents = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_audit_event
    WHERE account_id = 101
      AND utc_day = DATE '2026-10-26'
      AND event_kind = 'CARD_PROJECTED'
  `);
  const publishEvents = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_audit_event
    WHERE account_id = 101
      AND utc_day = DATE '2026-10-26'
      AND event_kind = 'SYNOPSIS_PUBLISHED'
  `);
  assert(
    Number(projectedEvents.rows[0]?.n) === 4 &&
      Number(publishEvents.rows[0]?.n) === 1,
    "audit chain recorded a replay",
  );
  const linked = await database.query(`
    SELECT
      count(*)::int AS n,
      bool_and(
        digest = accs_audit_digest(prev_digest, event_kind, entity_key, seq)
      ) AS digests_match,
      bool_and(
        prev_digest IS NOT DISTINCT FROM (
          SELECT p.digest
          FROM agent_accs_audit_event AS p
          WHERE p.account_id = e.account_id AND p.seq = e.seq - 1
        )
      ) AS links
    FROM agent_accs_audit_event AS e
    WHERE account_id = 101
  `);
  assert(
    Number(linked.rows[0]?.n) >= 5 &&
      linked.rows[0]?.digests_match === true &&
      linked.rows[0]?.links === true,
    `audit links do not recompute: ${JSON.stringify(linked.rows[0])}`,
  );

  await database.exec(`
    INSERT INTO agent_accs_profile_embedding (
      account_id, profile_id, profile_version, embedding_model, embedding_dims,
      embedding, definition_hash, source_watermark, updated_at
    ) VALUES (
      101, '10000000-0000-0000-0000-000000000001', 1,
      'reference-synopsis-tags-v1', 4, '[0.25,0.25,0.25,0.25]',
      '${"a".repeat(32)}', 'ack-hold-card-seal', TIMESTAMPTZ '2026-10-26 00:00:00+00'
    );
  `);
  await expectRejection(
    `INSERT INTO agent_accs_profile_embedding (
      account_id, profile_id, profile_version, embedding_model, embedding_dims,
      embedding, definition_hash, source_watermark, updated_at
    ) VALUES (
      101, '10000000-0000-0000-0000-000000000002', 1,
      'reference-synopsis-tags-v1', 4, '[0.2,0.2,0.2,0.4]',
      '${"b".repeat(32)}', 'ack-hold-card-seal', TIMESTAMPTZ '2026-10-26 00:00:00+00'
    )`,
    "DEFINITION HASH REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_profile_embedding
     SET definition_hash = '${"b".repeat(32)}'
     WHERE account_id = 101
       AND profile_id = '10000000-0000-0000-0000-000000000001'`,
    "DEFINITION HASH REJECTED",
  );
  await database.exec(`
    CREATE ROLE accs_embedding_writer NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_embedding_writer;
    GRANT SELECT ON agent_accs_profile TO accs_embedding_writer;
    GRANT SELECT, INSERT, UPDATE ON agent_accs_profile_embedding TO accs_embedding_writer;
  `);
  await database.exec("SET ROLE accs_embedding_writer");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      `UPDATE agent_accs_profile_embedding
       SET definition_hash = '${"b".repeat(32)}'
       WHERE account_id = 101
         AND profile_id = '10000000-0000-0000-0000-000000000001'`,
      "DEFINITION HASH REJECTED",
    );
    await expectRejection(
      `INSERT INTO agent_accs_profile_embedding (
        account_id, profile_id, profile_version, embedding_model, embedding_dims,
        embedding, definition_hash, source_watermark, updated_at
      ) VALUES (
        101, '10000000-0000-0000-0000-000000000002', 1,
        'reference-synopsis-tags-v1', 4, '[0.2,0.2,0.2,0.4]',
        '${"b".repeat(32)}', 'ack-hold-card-seal', TIMESTAMPTZ '2026-10-26 00:00:00+00'
      )`,
      "DEFINITION HASH REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  await database.exec(`
    UPDATE agent_accs_profile_embedding
    SET embedding = '[0.5,0.5,0,0]'
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000001'
  `);
  const discovered = await database.query(`
    SELECT e.profile_id::text AS profile_id,
           e.definition_hash AS embedding_hash,
           p.definition_hash AS approved_hash,
           p.status
    FROM agent_accs_profile_embedding AS e
    JOIN agent_accs_profile AS p
      ON p.account_id = e.account_id
     AND p.profile_id = e.profile_id
     AND p.profile_version = e.profile_version
    WHERE e.account_id = 101
    ORDER BY e.embedding <-> '[0.5,0.5,0,0]'
    LIMIT 1
  `);
  const mismatchedEmbedding = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_profile_embedding
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000002'
  `);
  assert(
    discovered.rows[0]?.profile_id === "10000000-0000-0000-0000-000000000001" &&
      discovered.rows[0]?.embedding_hash === "a".repeat(32) &&
      discovered.rows[0]?.approved_hash === "a".repeat(32) &&
      discovered.rows[0]?.status === "APPROVED" &&
      Number(mismatchedEmbedding.rows[0]?.n) === 0,
    `embedding hash drifted from the approved profile: ${JSON.stringify({
      discovered: discovered.rows[0],
      mismatched: mismatchedEmbedding.rows[0],
    })}`,
  );

  await expectRejection(
    cardInsert({
      day: "2026-10-26",
      consumer: "principal:consumer-late",
      cardId: "40000000-0000-0000-0000-000000000011",
    }),
    "SYNOPSIS ALREADY SEALED",
  );
  await expectRejection(
    project(
      "20000000-0000-0000-0000-000000000002",
      "2026-10-20",
      "principal:consumer-over-1",
    ),
    "DAY OVER CARD BUDGET",
  );
  await expectRejection(
    project(
      "20000000-0000-0000-0000-000000000003",
      "2026-10-21",
      "principal:consumer-budget-2",
    ),
    "PROJECT BUDGET EXCEEDED",
  );
  await expectRejection(
    project(
      "20000000-0000-0000-0000-000000000001",
      "2026-10-28",
      "principal:consumer-collision",
    ),
    "SECOND READER REJECTED",
  );
  await expectRejection(
    "SELECT project_agent_accs_card(202, '20000000-0000-0000-0000-000000000001', DATE '2026-10-26', 'principal:consumer-admitted-1')",
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    cardInsert({
      day: "2026-10-22",
      consumer: "principal:consumer-unsafe",
      cardId: "40000000-0000-0000-0000-000000000012",
      inlinesFactBody: true,
    }),
    "UNSAFE CARD REJECTED",
  );
  await expectRejection(
    cardInsert({
      day: "2026-10-22",
      consumer: "principal:consumer-tool",
      cardId: "40000000-0000-0000-0000-000000000013",
      executesTool: true,
    }),
    "UNSAFE CARD REJECTED",
  );
  await expectRejection(
    cardInsert({
      day: "2026-10-22",
      consumer: "principal:consumer-expiry",
      cardId: "40000000-0000-0000-0000-000000000014",
      opensNestedExpiry: true,
    }),
    "UNSAFE CARD REJECTED",
  );
  await expectRejection(
    cardInsert({
      day: "2026-10-22",
      consumer: "principal:consumer-packet",
      cardId: "40000000-0000-0000-0000-000000000015",
      packetScanUsed: true,
    }),
    "UNSAFE CARD REJECTED",
  );
  await expectRejection(
    cardInsert({
      day: "2026-10-22",
      consumer: "principal:consumer-trust",
      cardId: "40000000-0000-0000-0000-000000000016",
      ackPromotedToTrust: true,
    }),
    "UNSAFE CARD REJECTED",
  );
  await expectRejection(
    cardInsert({
      day: "2026-10-22",
      consumer: "principal:consumer-enrolled",
      cardId: "40000000-0000-0000-0000-000000000017",
      attestedKeyKind: "TRUSTED_ENROLLED",
    }),
    "TRUSTED ENROLLMENT REJECTED",
  );
  await expectRejection(
    cardInsert({
      day: "2026-10-22",
      consumer: "principal:consumer-scan",
      cardId: "40000000-0000-0000-0000-000000000018",
      accessPath: "BOARD_SCAN",
    }),
    "FULL SCAN REJECTED",
  );
  await expectRejection(
    "UPDATE agent_accs_sealed_card SET source_plane = 'ack-hold-card' WHERE account_id = 101",
    "SEALED CARD IMMUTABLE",
  );
  await expectRejection(
    `INSERT INTO agent_accs_day_column (
      account_id, utc_day, bucket, tally, updated_at
    ) VALUES (
      101, DATE '2026-10-22', 'ADMITTED', 1, TIMESTAMPTZ '2026-10-26 00:00:00+00'
    )`,
    "COLUMN TALLY REJECTED",
  );
  await expectRejection(
    `INSERT INTO agent_accs_synopsis (
      account_id, utc_day, synopsis_id, profile_id, profile_version,
      admitted_tally, refused_tally, omitted_tally, sealed_card_count,
      projected_count, max_cards_per_day, completeness, synopsis_class,
      synopsis_reason, trusted_next_action, body_visibility, access_path,
      metadata_trust, inlines_fact_body, executes_tool, opens_nested_expiry,
      packet_scan_used, second_reader_granted, synopsis_steward_a,
      synopsis_steward_b, digest, published_at
    ) VALUES (
      101, DATE '2026-10-22', 'a1000000-0000-0000-0000-000000000006',
      '10000000-0000-0000-0000-000000000001', 1,
      0, 0, 0, 0, 0, 100, 'COMPLETE', 'PUBLISHED', 'SEALED_CARDS_TALLIED',
      'READ_CARD_DAY_SYNOPSIS', 'OMITTED', 'COLUMN_PRUNE', 'UNTRUSTED_METADATA',
      FALSE, FALSE, FALSE, FALSE, FALSE, 'principal:accs-a', 'principal:accs-b',
      repeat('e', 32), TIMESTAMPTZ '2026-10-26 00:00:00+00'
    )`,
    "SYNOPSIS WRITE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_day_counter
     SET sealed_card_count = sealed_card_count + 1
     WHERE account_id = 101 AND utc_day = DATE '2026-10-26'`,
    "DAY COUNTER IMMUTABLE",
  );
  const sealedAfterForge = await database.query(`
    SELECT sealed_card_count,
           (SELECT count(*)::int FROM agent_accs_sealed_card
             WHERE account_id = 101 AND utc_day = DATE '2026-10-26') AS cards
    FROM agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-10-26'
  `);
  assert(
    Number(sealedAfterForge.rows[0]?.sealed_card_count) ===
      Number(sealedAfterForge.rows[0]?.cards) &&
      Number(sealedAfterForge.rows[0]?.cards) === 4,
    `forged seal count stuck: ${JSON.stringify(sealedAfterForge.rows[0])}`,
  );
  await expectRejection(
    `INSERT INTO agent_accs_day_counter (
       account_id, utc_day, sealed_card_count, projected_count, created_at, updated_at
     ) VALUES (
       101, DATE '2026-10-23', 1, 0, TIMESTAMPTZ '2026-10-26 00:00:00+00',
       TIMESTAMPTZ '2026-10-26 00:00:00+00'
     )`,
    "DAY COUNTER IMMUTABLE",
  );

  const scanRejected = await database.query(
    "SELECT reject_agent_accs_board_scan(101, 1000000, TRUE, TRUE) AS reason",
  );
  const scanAllowed = await database.query(
    "SELECT reject_agent_accs_board_scan(101, 10, TRUE, TRUE) AS reason",
  );
  const scanUnscoped = await database.query(
    "SELECT reject_agent_accs_board_scan(101, 1, TRUE, FALSE) AS reason",
  );
  const scanRows = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_scan_rejection WHERE account_id = 101 AND reason = 'FULL SCAN REJECTED'",
  );
  const scanUnknown = await database.query(
    "SELECT reject_agent_accs_board_scan(101, NULL, TRUE, TRUE) AS reason",
  );
  const scanNegative = await database.query(
    "SELECT reject_agent_accs_board_scan(101, -1, TRUE, TRUE) AS reason",
  );
  const scanRowsAfterEstimate = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_scan_rejection WHERE account_id = 101 AND reason = 'FULL SCAN REJECTED'",
  );
  assert(
    scanRejected.rows[0]?.reason === "FULL SCAN REJECTED" &&
      scanAllowed.rows[0]?.reason === null &&
      scanUnscoped.rows[0]?.reason === "FULL SCAN REJECTED" &&
      scanUnknown.rows[0]?.reason === "FULL SCAN REJECTED" &&
      scanNegative.rows[0]?.reason === "FULL SCAN REJECTED" &&
      Number(scanRows.rows[0]?.n) === 2 &&
      Number(scanRowsAfterEstimate.rows[0]?.n) === 4,
    `board scan gate mismatch: ${JSON.stringify({
      scanRejected: scanRejected.rows[0],
      scanAllowed: scanAllowed.rows[0],
      scanUnscoped: scanUnscoped.rows[0],
      scanUnknown: scanUnknown.rows[0],
      scanNegative: scanNegative.rows[0],
      scanRows: scanRows.rows[0],
      scanRowsAfterEstimate: scanRowsAfterEstimate.rows[0],
    })}`,
  );
  rejectionChecks += 4;

  const secondReader = await database.query(
    "SELECT reject_agent_accs_second_reader(101, 'principal:reader-2') AS reason",
  );
  const secondRows = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_second_reader_rejection WHERE account_id = 101",
  );
  assert(
    secondReader.rows[0]?.reason === "SECOND READER REJECTED" &&
      Number(secondRows.rows[0]?.n) === 1,
    "second reader grant was not rejected",
  );
  rejectionChecks += 1;

  const rejectionTraceBefore = await database.query(`
    SELECT
      (SELECT count(*)::int FROM agent_accs_scan_rejection WHERE account_id = 101) AS scans,
      (SELECT count(*)::int FROM agent_accs_second_reader_rejection WHERE account_id = 101) AS readers
  `);
  await expectRejection(
    "DELETE FROM agent_accs_scan_rejection WHERE account_id = 101",
    "REJECTION IMMUTABLE",
  );
  await expectRejection(
    `UPDATE agent_accs_scan_rejection
     SET board_row_estimate = 1
     WHERE account_id = 101`,
    "REJECTION IMMUTABLE",
  );
  await expectRejection(
    "TRUNCATE agent_accs_scan_rejection",
    "REJECTION IMMUTABLE",
  );
  await expectRejection(
    `INSERT INTO agent_accs_scan_rejection (
       account_id, rejection_id, board_row_estimate, reason, created_at
     ) VALUES (
       101, '70000000-0000-0000-0000-000000000001', 1000000,
       'FULL SCAN REJECTED', TIMESTAMPTZ '2026-10-26 00:00:00+00'
     )`,
    "REJECTION REJECTED",
  );
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM reject_agent_accs_board_scan(101, 1000000, TRUE, TRUE);
       INSERT INTO agent_accs_scan_rejection (
         account_id, rejection_id, board_row_estimate, reason, created_at
       ) VALUES (
         101, '70000000-0000-0000-0000-000000000002', 1000000,
         'FULL SCAN REJECTED', TIMESTAMPTZ '2026-10-26 00:00:00+00'
       );
     END $$;`,
    "REJECTION REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_second_reader_rejection
     SET requested_reader_principal_id = 'principal:forged'
     WHERE account_id = 101`,
    "REJECTION IMMUTABLE",
  );
  await expectRejection(
    "DELETE FROM agent_accs_second_reader_rejection WHERE account_id = 101",
    "REJECTION IMMUTABLE",
  );
  await expectRejection(
    "TRUNCATE agent_accs_second_reader_rejection",
    "REJECTION IMMUTABLE",
  );
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM set_config('accs.rejecting', 'on', true);
       INSERT INTO agent_accs_scan_rejection (
         account_id, rejection_id, board_row_estimate, reason, created_at
       ) VALUES (
         202, '70000000-0000-0000-0000-000000000003', NULL,
         'FULL SCAN REJECTED', TIMESTAMPTZ '2026-10-26 00:00:00+00'
       );
     END $$;`,
    "TENANT SCOPE REJECTED",
  );
  const rejectionTraceAfter = await database.query(`
    SELECT
      (SELECT count(*)::int FROM agent_accs_scan_rejection WHERE account_id = 101) AS scans,
      (SELECT count(*)::int FROM agent_accs_second_reader_rejection WHERE account_id = 101) AS readers,
      (SELECT count(*)::int FROM agent_accs_scan_rejection WHERE account_id = 202) AS neighbor_scans
  `);
  assert(
    Number(rejectionTraceAfter.rows[0]?.scans) ===
      Number(rejectionTraceBefore.rows[0]?.scans) &&
      Number(rejectionTraceAfter.rows[0]?.readers) ===
        Number(rejectionTraceBefore.rows[0]?.readers) &&
      Number(rejectionTraceAfter.rows[0]?.neighbor_scans) === 0,
    `rejection trace was rewritten: ${JSON.stringify({
      before: rejectionTraceBefore.rows[0],
      after: rejectionTraceAfter.rows[0],
    })}`,
  );
  const rejectionRecorded = await database.query(
    "SELECT reject_agent_accs_board_scan(101, 1000000, TRUE, TRUE) AS reason",
  );
  const rejectionTraceRecorded = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_scan_rejection WHERE account_id = 101",
  );
  assert(
    rejectionRecorded.rows[0]?.reason === "FULL SCAN REJECTED" &&
      Number(rejectionTraceRecorded.rows[0]?.n) ===
        Number(rejectionTraceBefore.rows[0]?.scans) + 1,
    `reject function stopped recording: ${JSON.stringify({
      recorded: rejectionRecorded.rows[0],
      trace: rejectionTraceRecorded.rows[0],
    })}`,
  );

  await database.exec(`
    ${cardInsert({
      day: "2026-10-30",
      consumer: "principal:consumer-race",
      cardId: "40000000-0000-0000-0000-000000000030",
    })}
    ${project(
      "20000000-0000-0000-0000-000000000001",
      "2026-10-30",
      "principal:consumer-race",
    )}
  `);
  await database.exec(`
    CREATE FUNCTION accs_probe_insert_card()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    AS $$
    BEGIN
      INSERT INTO agent_accs_sealed_card (
        account_id, utc_day, consumer_principal_id, ack_hold_card_id,
        reader_principal_id, source_plane, hold_card_class, hold_card_reason,
        hold_card_recorded, trusted_next_action, ack_hold_class, ack_hold_reason,
        ack_hold_recorded, effect_observation, attested_key_kind, body_visibility,
        access_path, inlines_fact_body, executes_tool, opens_nested_expiry,
        packet_scan_used, ack_promoted_to_trust, sealed_at, created_at
      ) VALUES (
        NEW.account_id, NEW.utc_day, 'principal:consumer-race-2',
        '40000000-0000-0000-0000-000000000031',
        'principal:reader-1', 'ack-hold-card', 'HOLD_PERCEIVED',
        'ACK_HELD_HOLD_PERCEIVED', TRUE, 'PERCEIVE_ACK_HELD_HOLD', 'ACK_HELD',
        'ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD', TRUE, 'ACKED',
        'AWAITING_CONFIRMATION', 'OMITTED', 'POINT_LOOKUP',
        FALSE, FALSE, FALSE, FALSE, FALSE,
        TIMESTAMPTZ '2026-10-26 00:00:00+00', TIMESTAMPTZ '2026-10-26 00:00:00+00'
      );
      RETURN NEW;
    END;
    $$;
    CREATE TRIGGER accs_probe_before_synopsis
    BEFORE INSERT ON agent_accs_synopsis
    FOR EACH ROW EXECUTE FUNCTION accs_probe_insert_card();
  `);
  await expectRejection(
    `SELECT publish_agent_accs_day_synopsis(
       101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-10-30',
       'a1000000-0000-0000-0000-000000000030'
     )`,
    "SYNOPSIS PUBLISH IN PROGRESS",
  );
  const raced = await database.query(`
    SELECT
      (SELECT count(*)::int FROM agent_accs_sealed_card
        WHERE account_id = 101 AND utc_day = DATE '2026-10-30') AS cards,
      (SELECT count(*)::int FROM agent_accs_synopsis
        WHERE account_id = 101 AND utc_day = DATE '2026-10-30') AS synopses
  `);
  assert(
    Number(raced.rows[0]?.cards) === 1 && Number(raced.rows[0]?.synopses) === 0,
    `publish admitted a card beside the seal: ${JSON.stringify(raced.rows[0])}`,
  );
  await database.exec(`
    DROP TRIGGER accs_probe_before_synopsis ON agent_accs_synopsis;
    DROP FUNCTION accs_probe_insert_card();
  `);
  await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-10-30',
      'a1000000-0000-0000-0000-000000000030'
    )
  `);
  const racedClosed = await database.query(`
    SELECT completeness, admitted_tally, sealed_card_count
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-30'
  `);
  const racedCounter = await database.query(`
    SELECT sealed_card_count, projected_count
    FROM agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-10-30'
  `);
  assert(
    racedClosed.rows[0]?.completeness === "COMPLETE" &&
      Number(racedClosed.rows[0]?.admitted_tally) === 1 &&
      Number(racedClosed.rows[0]?.sealed_card_count) === 1 &&
      Number(racedCounter.rows[0]?.sealed_card_count) === 1 &&
      Number(racedCounter.rows[0]?.projected_count) === 1,
    `closed race day drifted: ${JSON.stringify({
      synopsis: racedClosed.rows[0],
      counter: racedCounter.rows[0],
    })}`,
  );

  await database.exec(`
    ${cardInsert({
      day: "2026-10-31",
      consumer: "principal:consumer-forge-1",
      cardId: "40000000-0000-0000-0000-000000000032",
    })}
    ${cardInsert({
      day: "2026-10-31",
      consumer: "principal:consumer-forge-2",
      cardId: "40000000-0000-0000-0000-000000000033",
    })}
  `);
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM project_agent_accs_card(
         101, '20000000-0000-0000-0000-000000000001', DATE '2026-10-31',
         'principal:consumer-forge-1'
       );
       UPDATE agent_accs_day_column
       SET tally = tally + 1
       WHERE account_id = 101
         AND utc_day = DATE '2026-10-31'
         AND bucket = 'ADMITTED';
       UPDATE agent_accs_day_counter
       SET projected_count = projected_count + 1
       WHERE account_id = 101 AND utc_day = DATE '2026-10-31';
     END $$;`,
    "COLUMN TALLY REJECTED",
  );
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM project_agent_accs_card(
         101, '20000000-0000-0000-0000-000000000001', DATE '2026-10-31',
         'principal:consumer-forge-1'
       );
       INSERT INTO agent_accs_projection_ledger (
         account_id, utc_day, consumer_principal_id, ack_hold_card_id,
         bucket, projected_at
       ) VALUES (
         101, DATE '2026-10-31', 'principal:consumer-forge-2',
         '40000000-0000-0000-0000-000000000033', 'ADMITTED',
         TIMESTAMPTZ '2026-10-26 00:00:00+00'
       );
     END $$;`,
    "PROJECTION LEDGER REJECTED",
  );
  const forged = await database.query(`
    SELECT
      (SELECT count(*)::int FROM agent_accs_projection_ledger
        WHERE account_id = 101 AND utc_day = DATE '2026-10-31') AS ledger_rows,
      (SELECT count(*)::int FROM agent_accs_day_column
        WHERE account_id = 101 AND utc_day = DATE '2026-10-31') AS tally_rows,
      sealed_card_count,
      projected_count
    FROM agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-10-31'
  `);
  assert(
    Number(forged.rows[0]?.ledger_rows) === 0 &&
      Number(forged.rows[0]?.tally_rows) === 0 &&
      Number(forged.rows[0]?.sealed_card_count) === 2 &&
      Number(forged.rows[0]?.projected_count) === 0,
    `projection gate left a forged tally: ${JSON.stringify(forged.rows[0])}`,
  );
  await database.query(
    project(
      "20000000-0000-0000-0000-000000000001",
      "2026-10-31",
      "principal:consumer-forge-1",
    ),
  );
  const honest = await database.query(`
    SELECT
      (SELECT count(*)::int FROM agent_accs_projection_ledger
        WHERE account_id = 101 AND utc_day = DATE '2026-10-31') AS ledger_rows,
      (SELECT tally FROM agent_accs_day_column
        WHERE account_id = 101 AND utc_day = DATE '2026-10-31'
          AND bucket = 'ADMITTED') AS admitted_tally,
      projected_count,
      sealed_card_count
    FROM agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-10-31'
  `);
  assert(
    Number(honest.rows[0]?.ledger_rows) === 1 &&
      Number(honest.rows[0]?.admitted_tally) === 1 &&
      Number(honest.rows[0]?.projected_count) === 1 &&
      Number(honest.rows[0]?.sealed_card_count) === 2,
    `honest projection drifted: ${JSON.stringify(honest.rows[0])}`,
  );

  const lockDefs = await database.query(`
    SELECT proname, pg_get_functiondef(oid) AS def
    FROM pg_proc
    WHERE proname IN (
      'publish_agent_accs_day_synopsis',
      'project_agent_accs_card',
      'protect_agent_accs_sealed_card',
      'accs_lock_tenant_day'
    )
  `);
  const lockByName = Object.fromEntries(
    lockDefs.rows.map((row) => [row.proname, row.def]),
  );
  const publishLockAt = lockByName.publish_agent_accs_day_synopsis.indexOf(
    "accs_lock_tenant_day",
  );
  const publishReadAt = lockByName.publish_agent_accs_day_synopsis.indexOf(
    "INTO v_sealed",
  );
  const projectLockAt = lockByName.project_agent_accs_card.indexOf(
    "accs_lock_tenant_day",
  );
  const projectLedgerAt = lockByName.project_agent_accs_card.indexOf(
    "agent_accs_projection_ledger",
  );
  const projectGateOnAt = lockByName.project_agent_accs_card.indexOf(
    "set_config('accs.projecting', 'on'",
  );
  const projectCountAt = lockByName.project_agent_accs_card.indexOf(
    "projected_count = projected_count + 1",
  );
  const projectGateOffAt = lockByName.project_agent_accs_card.indexOf(
    "set_config('accs.projecting', 'off'",
  );
  const projectSessionAt = lockByName.project_agent_accs_card.indexOf(
    "consumed_project_units = consumed_project_units + 1",
  );
  const cardLockAt = lockByName.protect_agent_accs_sealed_card.indexOf(
    "accs_lock_tenant_day",
  );
  const cardSealAt = lockByName.protect_agent_accs_sealed_card.indexOf(
    "SYNOPSIS ALREADY SEALED",
  );
  const lockTenantAt = lockByName.accs_lock_tenant_day.indexOf(
    "accs_require_tenant",
  );
  const lockAcquireAt = lockByName.accs_lock_tenant_day.indexOf(
    "pg_advisory_xact_lock",
  );
  assert(
    lockByName.accs_lock_tenant_day.includes("pg_catalog.hashtextextended") &&
      !lockByName.accs_lock_tenant_day.includes("hashtext(") &&
      lockTenantAt !== -1 &&
      lockAcquireAt !== -1 &&
      lockTenantAt < lockAcquireAt &&
      publishLockAt !== -1 &&
      publishReadAt !== -1 &&
      publishLockAt < publishReadAt &&
      projectLockAt !== -1 &&
      projectLedgerAt !== -1 &&
      projectLockAt < projectLedgerAt &&
      projectGateOnAt !== -1 &&
      projectCountAt !== -1 &&
      projectGateOffAt !== -1 &&
      projectSessionAt !== -1 &&
      projectGateOnAt < projectCountAt &&
      projectCountAt < projectGateOffAt &&
      projectGateOffAt < projectSessionAt &&
      cardLockAt !== -1 &&
      cardSealAt !== -1 &&
      cardLockAt < cardSealAt &&
      lockByName.protect_agent_accs_sealed_card.includes(
        "public.agent_accs_synopsis",
      ) &&
      lockByName.publish_agent_accs_day_synopsis.includes(
        "public.agent_accs_day_counter",
      ),
    "tenant-day lock must precede the counter read, the ledger read, and the seal check, and the projection gate must close before the session write",
  );

  const auditDef = await database.query(`
    SELECT pg_get_functiondef(oid) AS def
    FROM pg_proc
    WHERE proname = 'accs_append_audit'
  `);
  const auditBody = auditDef.rows[0]?.def ?? "";
  const auditTenantAt = auditBody.indexOf("accs_require_tenant");
  const auditLockAt = auditBody.indexOf("accs_lock_audit_chain");
  const auditOnAt = auditBody.indexOf("set_config('accs.auditing', 'on'");
  const auditInsertAt = auditBody.indexOf(
    "INSERT INTO public.agent_accs_audit_event",
  );
  const auditOffAt = auditBody.indexOf("set_config('accs.auditing', 'off'");
  assert(
    auditTenantAt !== -1 &&
      auditLockAt !== -1 &&
      auditOnAt !== -1 &&
      auditInsertAt !== -1 &&
      auditOffAt !== -1 &&
      auditTenantAt < auditLockAt &&
      auditLockAt < auditOnAt &&
      auditOnAt < auditInsertAt &&
      auditInsertAt < auditOffAt &&
      auditBody.includes("FROM public.agent_accs_audit_event"),
    "audit append must scope the tenant, lock the chain, and clear the gate before return",
  );
  const auditProtectDef = await database.query(`
    SELECT pg_get_functiondef(oid) AS def
    FROM pg_proc
    WHERE proname = 'protect_agent_accs_audit_event'
  `);
  const auditProtectBody = auditProtectDef.rows[0]?.def ?? "";
  const auditProtectTenantAt = auditProtectBody.indexOf("TENANT SCOPE REJECTED");
  const auditProtectFlagAt = auditProtectBody.indexOf("accs.auditing");
  const auditProtectLockAt = auditProtectBody.indexOf("accs_lock_audit_chain");
  assert(
    auditProtectTenantAt !== -1 &&
      auditProtectFlagAt !== -1 &&
      auditProtectLockAt !== -1 &&
      auditProtectTenantAt < auditProtectFlagAt &&
      auditProtectFlagAt < auditProtectLockAt,
    "audit trigger must reject a foreign account before the flag and the chain lock",
  );
  const auditLockDef = await database.query(`
    SELECT pg_get_functiondef(oid) AS def
    FROM pg_proc
    WHERE proname = 'accs_lock_audit_chain'
  `);
  const auditLockBody = auditLockDef.rows[0]?.def ?? "";
  const helperTenantAt = auditLockBody.indexOf("accs_require_tenant");
  const helperLockAt = auditLockBody.indexOf("pg_advisory_xact_lock");
  assert(
    auditLockBody.includes("SECURITY DEFINER") &&
      lockByName.accs_lock_tenant_day.includes("SECURITY DEFINER") &&
      helperTenantAt !== -1 &&
      helperLockAt !== -1 &&
      helperTenantAt < helperLockAt,
    "advisory locks must run as the definer after the tenant check",
  );

  await expectRejection(
    `DELETE FROM agent_accs_audit_event WHERE account_id = 101 AND seq = 1`,
    "AUDIT CHAIN IMMUTABLE",
  );
  await expectRejection(
    `UPDATE agent_accs_audit_event
     SET entity_key = 'forged'
     WHERE account_id = 101 AND seq = 1`,
    "AUDIT CHAIN IMMUTABLE",
  );
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM set_config('accs.auditing', 'on', true);
       UPDATE agent_accs_audit_event
       SET entity_key = 'forged'
       WHERE account_id = 101 AND seq = 1;
     END $$;`,
    "AUDIT CHAIN IMMUTABLE",
  );
  await expectRejection(
    `INSERT INTO agent_accs_audit_event (
       account_id, seq, utc_day, event_kind, entity_key, prev_digest, digest, created_at
     ) VALUES (
       101, 1, DATE '2026-11-01', 'CARD_PROJECTED', 'forged', NULL, repeat('f', 32),
       TIMESTAMPTZ '2026-10-26 00:00:00+00'
     )`,
    "AUDIT CHAIN REJECTED",
  );
  await database.exec(`
    ${cardInsert({
      day: "2026-11-01",
      consumer: "principal:consumer-audit",
      cardId: "40000000-0000-0000-0000-000000000140",
    })}
  `);
  await expectRejection(
    `DO $$
     DECLARE
       v_prev TEXT;
       v_seq BIGINT;
       v_digest TEXT;
     BEGIN
       PERFORM project_agent_accs_card(
         101, '20000000-0000-0000-0000-000000000001', DATE '2026-11-01',
         'principal:consumer-audit'
       );
       SELECT digest, seq INTO v_prev, v_seq
       FROM agent_accs_audit_event
       WHERE account_id = 101
       ORDER BY seq DESC
       LIMIT 1;
       v_seq := COALESCE(v_seq, 0) + 1;
       v_digest := accs_audit_digest(v_prev, 'CARD_PROJECTED', 'forged-after', v_seq);
       INSERT INTO agent_accs_audit_event (
         account_id, seq, utc_day, event_kind, entity_key, prev_digest, digest, created_at
       ) VALUES (
         101, v_seq, DATE '2026-11-01', 'CARD_PROJECTED', 'forged-after', v_prev,
         v_digest, TIMESTAMPTZ '2026-10-26 00:00:00+00'
       );
     END $$;`,
    "AUDIT CHAIN REJECTED",
  );
  const auditAfterForge = await database.query(`
    SELECT
      (SELECT count(*)::int FROM agent_accs_projection_ledger
        WHERE account_id = 101 AND utc_day = DATE '2026-11-01') AS ledger_rows,
      (SELECT count(*)::int FROM agent_accs_audit_event
        WHERE account_id = 101 AND utc_day = DATE '2026-11-01') AS audit_rows,
      (SELECT count(*)::int FROM agent_accs_audit_event
        WHERE account_id = 101
          AND entity_key IN ('forged', 'forged-after')) AS forged_rows
  `);
  assert(
    Number(auditAfterForge.rows[0]?.ledger_rows) === 0 &&
      Number(auditAfterForge.rows[0]?.audit_rows) === 0 &&
      Number(auditAfterForge.rows[0]?.forged_rows) === 0,
    `audit gate left a forged event: ${JSON.stringify(auditAfterForge.rows[0])}`,
  );
  const chainAfter = await database.query(`
    SELECT
      bool_and(
        digest = accs_audit_digest(prev_digest, event_kind, entity_key, seq)
      ) AS digests_match,
      bool_and(
        prev_digest IS NOT DISTINCT FROM (
          SELECT p.digest
          FROM agent_accs_audit_event AS p
          WHERE p.account_id = e.account_id AND p.seq = e.seq - 1
        )
      ) AS links
    FROM agent_accs_audit_event AS e
    WHERE account_id = 101
  `);
  assert(
    chainAfter.rows[0]?.digests_match === true && chainAfter.rows[0]?.links === true,
    `audit chain drifted after rejected writes: ${JSON.stringify(chainAfter.rows[0])}`,
  );

  const auditCountBeforeCall = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_audit_event WHERE account_id = 101",
  );
  await expectRejection(
    `SELECT accs_append_audit(101, DATE '2026-10-26', 'CARD_PROJECTED', 'forged|ADMITTED')`,
    "AUDIT CHAIN REJECTED",
  );
  const auditCountAfterCall = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_audit_event WHERE account_id = 101",
  );
  assert(
    Number(auditCountAfterCall.rows[0]?.n) === Number(auditCountBeforeCall.rows[0]?.n),
    `append without a ticket wrote a link: ${JSON.stringify(auditCountAfterCall.rows[0])}`,
  );

  await expectRejection(
    "TRUNCATE agent_accs_audit_event",
    "AUDIT CHAIN IMMUTABLE",
  );
  await expectRejection(
    "TRUNCATE agent_accs_sealed_card CASCADE",
    "SEALED CARD IMMUTABLE",
  );
  await expectRejection(
    "TRUNCATE agent_accs_day_counter",
    "DAY COUNTER IMMUTABLE",
  );
  await expectRejection(
    "TRUNCATE agent_accs_day_column",
    "COLUMN TALLY REJECTED",
  );
  await expectRejection(
    "TRUNCATE agent_accs_projection_ledger",
    "PROJECTION LEDGER IMMUTABLE",
  );
  await expectRejection(
    "TRUNCATE agent_accs_synopsis",
    "SYNOPSIS IMMUTABLE",
  );
  const auditCountAfterTruncate = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_audit_event WHERE account_id = 101",
  );
  assert(
    Number(auditCountAfterTruncate.rows[0]?.n) === Number(auditCountBeforeCall.rows[0]?.n),
    `truncate rewrote the audit chain: ${JSON.stringify(auditCountAfterTruncate.rows[0])}`,
  );

  await database.exec(`
    INSERT INTO agent_accs_profile (
      account_id, profile_id, profile_version, status, definition_hash,
      max_cards_per_day, budget_project_units, synopsis_steward_a,
      synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
    ) VALUES (
      101, '10000000-0000-0000-0000-000000000004', 1, 'DRAFT', '${"e".repeat(32)}',
      100, 10, 'principal:accs-a', 'principal:accs-b',
      'procedure:fold-admitted-count-card-day',
      '30000000-0000-0000-0000-000000000001',
      TIMESTAMPTZ '2026-10-26 00:00:00+00', NULL
    );
    SELECT approve_agent_accs_profile(
      101, '10000000-0000-0000-0000-000000000004', 1, '${"e".repeat(32)}'
    );
  `);
  await expectRejection(
    `UPDATE agent_accs_profile
     SET status = 'REVOKED', max_cards_per_day = 7, budget_project_units = 9
     WHERE account_id = 101
       AND profile_id = '10000000-0000-0000-0000-000000000004'`,
    "APPROVED PROFILE IMMUTABLE",
  );
  await database.exec(`
    UPDATE agent_accs_profile
    SET status = 'REVOKED'
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000004'
  `);
  const revokedProfile = await database.query(`
    SELECT status, max_cards_per_day, budget_project_units
    FROM agent_accs_profile
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000004'
  `);
  assert(
    revokedProfile.rows[0]?.status === "REVOKED" &&
      Number(revokedProfile.rows[0]?.max_cards_per_day) === 100 &&
      Number(revokedProfile.rows[0]?.budget_project_units) === 10,
    `revoke rewrote the approved budget: ${JSON.stringify(revokedProfile.rows[0])}`,
  );
  await expectRejection(
    `DELETE FROM agent_accs_profile
     WHERE account_id = 101
       AND profile_id = '10000000-0000-0000-0000-000000000004'`,
    "APPROVED PROFILE IMMUTABLE",
  );
  await database.exec(`
    INSERT INTO agent_accs_profile (
      account_id, profile_id, profile_version, status, definition_hash,
      max_cards_per_day, budget_project_units, synopsis_steward_a,
      synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
    ) VALUES (
      101, '10000000-0000-0000-0000-000000000005', 1, 'DRAFT', '${"f".repeat(32)}',
      100, 10, 'principal:accs-a', 'principal:accs-b',
      'procedure:fold-admitted-count-card-day',
      '30000000-0000-0000-0000-000000000001',
      TIMESTAMPTZ '2026-10-26 00:00:00+00', NULL
    );
    SELECT approve_agent_accs_profile(
      101, '10000000-0000-0000-0000-000000000005', 1, '${"f".repeat(32)}'
    );
  `);
  await expectRejection(
    `UPDATE agent_accs_profile
     SET profile_version = 7
     WHERE account_id = 101
       AND profile_id = '10000000-0000-0000-0000-000000000005'`,
    "APPROVED PROFILE IMMUTABLE",
  );
  await expectRejection(
    `UPDATE agent_accs_profile
     SET account_id = 202
     WHERE profile_id = '10000000-0000-0000-0000-000000000005'`,
    "APPROVED PROFILE IMMUTABLE",
  );
  await expectRejection(
    `DELETE FROM agent_accs_profile
     WHERE profile_id = '10000000-0000-0000-0000-000000000005'`,
    "APPROVED PROFILE IMMUTABLE",
  );
  const approvedIdentity = await database.query(`
    SELECT profile_version, account_id::text AS account_id, status
    FROM agent_accs_profile
    WHERE profile_id = '10000000-0000-0000-0000-000000000005'
  `);
  assert(
    Number(approvedIdentity.rows[0]?.profile_version) === 1 &&
      approvedIdentity.rows[0]?.account_id === "101" &&
      approvedIdentity.rows[0]?.status === "APPROVED",
    `approved profile identity moved: ${JSON.stringify(approvedIdentity.rows[0])}`,
  );
  await database.exec(`
    INSERT INTO agent_accs_profile (
      account_id, profile_id, profile_version, status, definition_hash,
      max_cards_per_day, budget_project_units, synopsis_steward_a,
      synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
    ) VALUES (
      101, '10000000-0000-0000-0000-000000000006', 1, 'DRAFT', '${"c".repeat(32)}',
      100, 10, 'principal:accs-a', 'principal:accs-b',
      'procedure:fold-admitted-count-card-day',
      '30000000-0000-0000-0000-000000000001',
      TIMESTAMPTZ '2026-10-26 00:00:00+00', NULL
    );
    DELETE FROM agent_accs_profile
    WHERE profile_id = '10000000-0000-0000-0000-000000000006';
  `);
  const draftGone = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_profile
    WHERE profile_id = '10000000-0000-0000-0000-000000000006'
  `);
  assert(
    Number(draftGone.rows[0]?.n) === 0,
    `draft profile delete was rejected: ${JSON.stringify(draftGone.rows[0])}`,
  );
  const profilesBeforeTruncate = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_profile",
  );
  await expectRejection(
    "TRUNCATE agent_accs_profile CASCADE",
    "APPROVED PROFILE IMMUTABLE",
  );
  const profilesAfterTruncate = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_profile",
  );
  assert(
    Number(profilesAfterTruncate.rows[0]?.n) ===
      Number(profilesBeforeTruncate.rows[0]?.n) &&
      Number(profilesAfterTruncate.rows[0]?.n) > 0,
    `truncate removed approved profiles: ${JSON.stringify(profilesAfterTruncate.rows[0])}`,
  );

  await expectRejection(
    `DO $$
     BEGIN
       PERFORM set_config('accs.publishing', 'on', true);
       UPDATE agent_accs_synopsis
       SET profile_id = '10000000-0000-0000-0000-0000000000aa'
       WHERE account_id = 101
         AND utc_day = DATE '2026-10-26'
         AND completeness = 'COMPLETE';
     END $$;`,
    "SYNOPSIS IMMUTABLE",
  );
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM set_config('accs.publishing', 'on', true);
       UPDATE agent_accs_synopsis
       SET digest = repeat('a', 32)
       WHERE account_id = 101
         AND utc_day = DATE '2026-10-26'
         AND completeness = 'COMPLETE';
     END $$;`,
    "SYNOPSIS DRIFT REJECTED",
  );
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM set_config('accs.publishing', 'on', true);
       UPDATE agent_accs_synopsis
       SET utc_day = DATE '2026-12-12',
           digest = accs_synopsis_digest(
             account_id, DATE '2026-12-12', profile_id, profile_version, completeness,
             admitted_tally, refused_tally, omitted_tally, sealed_card_count
           )
       WHERE account_id = 101
         AND utc_day = DATE '2026-10-02';
     END $$;`,
    "SYNOPSIS IMMUTABLE",
  );
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM set_config('accs.publishing', 'on', true);
       UPDATE agent_accs_synopsis
       SET profile_id = '10000000-0000-0000-0000-000000000002',
           profile_version = 1,
           digest = accs_synopsis_digest(
             account_id, utc_day, '10000000-0000-0000-0000-000000000002'::uuid, 1,
             completeness, admitted_tally, refused_tally, omitted_tally, sealed_card_count
           )
       WHERE account_id = 101
         AND utc_day = DATE '2026-10-02';
     END $$;`,
    "SYNOPSIS IMMUTABLE",
  );
  await database.exec(`
    CREATE ROLE accs_synopsis_writer NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_synopsis_writer;
    GRANT SELECT, UPDATE ON agent_accs_synopsis TO accs_synopsis_writer;
  `);
  await database.exec("SET ROLE accs_synopsis_writer");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      `SELECT set_config('accs.publishing', 'on', true);
       UPDATE agent_accs_synopsis
       SET utc_day = DATE '2026-12-12',
           digest = accs_synopsis_digest(
             account_id, DATE '2026-12-12', profile_id, profile_version, completeness,
             admitted_tally, refused_tally, omitted_tally, sealed_card_count
           )
       WHERE account_id = 101
         AND utc_day = DATE '2026-10-02';`,
      "SYNOPSIS IMMUTABLE",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  await database.exec(`
    SELECT set_config('accs.publishing', 'on', true);
    UPDATE agent_accs_synopsis
    SET published_at = TIMESTAMPTZ '2026-10-26 01:00:00+00'
    WHERE account_id = 101
      AND utc_day = DATE '2026-10-02';
    SELECT set_config('accs.publishing', 'off', true);
  `);
  const synopsisIdentity = await database.query(`
    SELECT utc_day::text AS utc_day,
           profile_id::text AS profile_id,
           profile_version,
           completeness::text AS completeness,
           published_at = TIMESTAMPTZ '2026-10-26 01:00:00+00' AS touched
    FROM agent_accs_synopsis
    WHERE account_id = 101
      AND utc_day = DATE '2026-10-02'
  `);
  assert(
    synopsisIdentity.rows[0]?.utc_day === "2026-10-02" &&
      synopsisIdentity.rows[0]?.profile_id ===
        "10000000-0000-0000-0000-000000000001" &&
      Number(synopsisIdentity.rows[0]?.profile_version) === 1 &&
      synopsisIdentity.rows[0]?.completeness === "AWAITING_PROJECTION" &&
      synopsisIdentity.rows[0]?.touched === true,
    `synopsis identity moved: ${JSON.stringify(synopsisIdentity.rows[0])}`,
  );
  const digestStillMatches = await database.query(`
    SELECT bool_and(
      digest = accs_synopsis_digest(
        account_id, utc_day, profile_id, profile_version, completeness,
        admitted_tally, refused_tally, omitted_tally, sealed_card_count
      )
    ) AS matches
    FROM agent_accs_synopsis
    WHERE account_id = 101
  `);
  assert(
    digestStillMatches.rows[0]?.matches === true,
    `synopsis digest no longer recomputes: ${JSON.stringify(digestStillMatches.rows[0])}`,
  );

  const forgedComplete = `
    UPDATE agent_accs_synopsis
    SET admitted_tally = 9,
        refused_tally = 0,
        omitted_tally = 0,
        sealed_card_count = 9,
        projected_count = 9,
        completeness = 'COMPLETE',
        synopsis_class = 'PUBLISHED',
        synopsis_reason = 'SEALED_CARDS_TALLIED',
        trusted_next_action = 'READ_CARD_DAY_SYNOPSIS',
        digest = accs_synopsis_digest(
          account_id, utc_day, profile_id, profile_version,
          'COMPLETE', 9, 0, 0, 9
        )
    WHERE account_id = 101
      AND utc_day = DATE '2026-10-02'
  `;
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM set_config('accs.publishing', 'on', true);
       ${forgedComplete};
     END $$;`,
    "SYNOPSIS DRIFT REJECTED",
  );
  await database.exec(`
    CREATE ROLE accs_synopsis_folder NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_synopsis_folder;
    GRANT SELECT, UPDATE ON agent_accs_synopsis TO accs_synopsis_folder;
  `);
  await database.exec("SET ROLE accs_synopsis_folder");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      `SELECT set_config('accs.publishing', 'on', true);
       ${forgedComplete};`,
      "SYNOPSIS DRIFT REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  await database.exec(`
    SELECT set_config('accs.publishing', 'on', true);
    UPDATE agent_accs_synopsis
    SET projected_count = 1
    WHERE account_id = 101
      AND utc_day = DATE '2026-10-02';
    SELECT set_config('accs.publishing', 'off', true);
    ${cardInsert({
      day: "2026-11-09",
      consumer: "principal:consumer-fold",
      cardId: "40000000-0000-0000-0000-000000000109",
    })}
  `);
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM set_config('accs.publishing', 'on', true);
       INSERT INTO agent_accs_synopsis (
         account_id, utc_day, synopsis_id, profile_id, profile_version,
         admitted_tally, refused_tally, omitted_tally, sealed_card_count,
         projected_count, max_cards_per_day, completeness, synopsis_class,
         synopsis_reason, trusted_next_action, body_visibility, access_path,
         metadata_trust, inlines_fact_body, executes_tool, opens_nested_expiry,
         packet_scan_used, second_reader_granted, synopsis_steward_a,
         synopsis_steward_b, digest, published_at
       ) VALUES (
         101, DATE '2026-11-09', '50000000-0000-0000-0000-000000000109',
         '10000000-0000-0000-0000-000000000001', 1,
         9, 0, 0, 9, 9, 100, 'COMPLETE', 'PUBLISHED', 'SEALED_CARDS_TALLIED',
         'READ_CARD_DAY_SYNOPSIS', 'OMITTED', 'COLUMN_PRUNE', 'UNTRUSTED_METADATA',
         FALSE, FALSE, FALSE, FALSE, FALSE, 'principal:accs-a', 'principal:accs-b',
         accs_synopsis_digest(
           101, DATE '2026-11-09', '10000000-0000-0000-0000-000000000001', 1,
           'COMPLETE', 9, 0, 0, 9
         ),
         TIMESTAMPTZ '2026-11-09 00:00:00+00'
       );
     END $$;`,
    "SYNOPSIS DRIFT REJECTED",
  );
  const forgedInsertAbsent = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-11-09'
  `);
  const foldPublish = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-11-09',
      '50000000-0000-0000-0000-000000000110'
    ) AS digest
  `);
  const foldRow = await database.query(`
    SELECT completeness::text AS completeness, admitted_tally, projected_count
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-11-09'
  `);
  const foldRollup = await database.query(
    "SELECT count(*)::int AS n FROM read_agent_accs_rollup(101, DATE '2026-11-09')",
  );
  const awaitingAfterForge = await database.query(`
    SELECT completeness::text AS completeness,
           admitted_tally,
           projected_count,
           utc_day::text AS utc_day
    FROM agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-02'
  `);
  const awaitingRollup = await database.query(
    "SELECT count(*)::int AS n FROM read_agent_accs_rollup(101, DATE '2026-10-02')",
  );
  assert(
    Number(forgedInsertAbsent.rows[0]?.n) === 0 &&
      foldRow.rows[0]?.completeness === "AWAITING_PROJECTION" &&
      foldRow.rows[0]?.admitted_tally === null &&
      Number(foldRollup.rows[0]?.n) === 0 &&
      typeof foldPublish.rows[0]?.digest === "string" &&
      awaitingAfterForge.rows[0]?.completeness === "AWAITING_PROJECTION" &&
      awaitingAfterForge.rows[0]?.admitted_tally === null &&
      Number(awaitingAfterForge.rows[0]?.projected_count) === 1 &&
      Number(awaitingRollup.rows[0]?.n) === 0,
    `forged synopsis became agent-visible: ${JSON.stringify({
      insert: forgedInsertAbsent.rows[0],
      fold: foldRow.rows[0],
      rollup: foldRollup.rows[0],
      awaiting: awaitingAfterForge.rows[0],
      awaitingRollup: awaitingRollup.rows[0],
    })}`,
  );

  await database.exec(`
    SELECT set_config('app.account_id', '202', false);
    INSERT INTO agent_accs_authorization_evidence (
      account_id, evidence_id, principal_id, evidence_digest, created_at
    ) VALUES (
      202, '30000000-0000-0000-0000-000000000202', 'principal:operator-202',
      repeat('b', 32), TIMESTAMPTZ '2026-10-26 00:00:00+00'
    );
    INSERT INTO agent_accs_profile (
      account_id, profile_id, profile_version, status, definition_hash,
      max_cards_per_day, budget_project_units, synopsis_steward_a,
      synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
    ) VALUES (
      202, '10000000-0000-0000-0000-000000000202', 1, 'DRAFT', '${"e".repeat(32)}',
      100, 10, 'principal:accs-a', 'principal:accs-b',
      'procedure:fold-admitted-count-card-day',
      '30000000-0000-0000-0000-000000000202',
      TIMESTAMPTZ '2026-10-26 00:00:00+00', NULL
    );
    SELECT approve_agent_accs_profile(
      202, '10000000-0000-0000-0000-000000000202', 1, '${"e".repeat(32)}'
    );
    SELECT publish_agent_accs_day_synopsis(
      202, '10000000-0000-0000-0000-000000000202', 1, DATE '2026-12-01',
      '50000000-0000-0000-0000-000000000202'
    );
    SELECT set_config('app.account_id', '101', false);
    SELECT set_config('accs.publishing', 'off', true);
    CREATE ROLE accs_writer NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_writer;
    GRANT INSERT ON agent_accs_sealed_card TO accs_writer;
  `);
  const neighborSynopsisBefore = await database.query(`
    SELECT count(*)::int AS n, min(published_at)::text AS published_at
    FROM agent_accs_synopsis
    WHERE account_id = 202
  `);
  function crossTenantSynopsis(account, day, profileId, admitted, sealed) {
    return `
      SELECT set_config('accs.publishing', 'on', true);
      INSERT INTO agent_accs_synopsis (
        account_id, utc_day, synopsis_id, profile_id, profile_version,
        admitted_tally, refused_tally, omitted_tally, sealed_card_count,
        projected_count, max_cards_per_day, completeness, synopsis_class,
        synopsis_reason, trusted_next_action, body_visibility, access_path,
        metadata_trust, inlines_fact_body, executes_tool, opens_nested_expiry,
        packet_scan_used, second_reader_granted, synopsis_steward_a,
        synopsis_steward_b, digest, published_at
      ) VALUES (
        ${account}, DATE '${day}', gen_random_uuid(),
        '${profileId}', 1,
        ${admitted}, 0, 0, ${sealed}, ${sealed}, 100, 'COMPLETE', 'PUBLISHED',
        'SEALED_CARDS_TALLIED', 'READ_CARD_DAY_SYNOPSIS', 'OMITTED', 'COLUMN_PRUNE',
        'UNTRUSTED_METADATA', FALSE, FALSE, FALSE, FALSE, FALSE,
        'principal:accs-a', 'principal:accs-b',
        accs_synopsis_digest(
          ${account}, DATE '${day}', '${profileId}', 1,
          'COMPLETE', ${admitted}, 0, 0, ${sealed}
        ),
        TIMESTAMPTZ '2026-11-10 00:00:00+00'
      );
    `;
  }
  const neighborProfile = "10000000-0000-0000-0000-000000000202";
  const unknownProfile = "10000000-0000-0000-0000-000000000303";
  await expectRejection(
    crossTenantSynopsis(202, "2026-12-02", neighborProfile, 0, 0),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    crossTenantSynopsis(202, "2026-12-03", neighborProfile, 9, 9),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    crossTenantSynopsis(303, "2026-12-04", unknownProfile, 0, 0),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `SELECT set_config('accs.publishing', 'on', true);
     UPDATE agent_accs_synopsis
     SET published_at = TIMESTAMPTZ '2026-11-10 01:00:00+00'
     WHERE account_id = 202 AND utc_day = DATE '2026-12-01';`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    CREATE ROLE accs_synopsis_scope NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_synopsis_scope;
    GRANT INSERT, UPDATE ON agent_accs_synopsis TO accs_synopsis_scope;
  `);
  await database.exec("SET ROLE accs_synopsis_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      crossTenantSynopsis(202, "2026-12-05", neighborProfile, 0, 0),
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      crossTenantSynopsis(202, "2026-12-06", neighborProfile, 9, 9),
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      crossTenantSynopsis(303, "2026-12-07", unknownProfile, 0, 0),
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await database.exec("SELECT set_config('accs.publishing', 'off', false);");
  }
  const neighborSynopsisAfter = await database.query(`
    SELECT count(*)::int AS n, min(published_at)::text AS published_at
    FROM agent_accs_synopsis
    WHERE account_id = 202
  `);
  const unknownSynopsis = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_synopsis WHERE account_id = 303",
  );
  assert(
    Number(neighborSynopsisBefore.rows[0]?.n) === 1 &&
      Number(neighborSynopsisAfter.rows[0]?.n) === 1 &&
      neighborSynopsisAfter.rows[0]?.published_at ===
        neighborSynopsisBefore.rows[0]?.published_at &&
      Number(unknownSynopsis.rows[0]?.n) === 0,
    `cross-tenant synopsis write landed: ${JSON.stringify({
      before: neighborSynopsisBefore.rows[0],
      after: neighborSynopsisAfter.rows[0],
      unknown: unknownSynopsis.rows[0],
    })}`,
  );
  await database.exec("SET ROLE accs_writer");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      cardInsert({
        day: "2026-12-01",
        consumer: "principal:consumer-oracle-sealed",
        cardId: "40000000-0000-0000-0000-000000000902",
        account: 202,
      }),
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      cardInsert({
        day: "2026-12-02",
        consumer: "principal:consumer-oracle-empty",
        cardId: "40000000-0000-0000-0000-000000000903",
        account: 202,
      }),
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }

  const neighborCounterBefore = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_day_counter WHERE account_id = 202 AND utc_day = DATE '2026-11-11'",
  );
  await expectRejection(
    `SELECT set_config('accs.sealing', 'on', true);
     INSERT INTO agent_accs_day_counter (
       account_id, utc_day, sealed_card_count, projected_count, created_at, updated_at
     ) VALUES (
       202, DATE '2026-11-11', 1, 0,
       TIMESTAMPTZ '2026-11-11 00:00:00+00', TIMESTAMPTZ '2026-11-11 00:00:00+00'
     );`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec("SELECT set_config('app.account_id', '202', false);");
  const emptyNeighborPublish = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      202, '10000000-0000-0000-0000-000000000202', 1, DATE '2026-11-11',
      '50000000-0000-0000-0000-000000000211'
    ) AS digest
  `);
  const emptyNeighborRow = await database.query(`
    SELECT completeness::text AS completeness,
           admitted_tally,
           sealed_card_count,
           projected_count
    FROM agent_accs_synopsis
    WHERE account_id = 202 AND utc_day = DATE '2026-11-11'
  `);
  const emptyNeighborRollup = await database.query(`
    SELECT coalesce(sum(tally), 0)::int AS tally
    FROM read_agent_accs_rollup(202, DATE '2026-11-11')
  `);
  const neighborCounterAfterInsert = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_day_counter WHERE account_id = 202 AND utc_day = DATE '2026-11-11'",
  );
  await database.exec(`
    ${cardInsert({
      day: "2026-11-16",
      consumer: "principal:consumer-counter-202",
      cardId: "40000000-0000-0000-0000-000000000216",
      account: 202,
    })}
  `);
  const neighborCounterSealed = await database.query(`
    SELECT sealed_card_count, projected_count, updated_at::text AS updated_at
    FROM agent_accs_day_counter
    WHERE account_id = 202 AND utc_day = DATE '2026-11-16'
  `);
  await database.exec(`
    SELECT set_config('app.account_id', '101', false);
    SELECT set_config('accs.sealing', 'off', false);
  `);
  await expectRejection(
    `SELECT set_config('accs.sealing', 'on', true);
     UPDATE agent_accs_day_counter
     SET sealed_card_count = sealed_card_count + 1
     WHERE account_id = 202 AND utc_day = DATE '2026-11-16';`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_day_counter
     SET updated_at = TIMESTAMPTZ '2026-11-11 01:00:00+00'
     WHERE account_id = 202 AND utc_day = DATE '2026-11-16'`,
    "TENANT SCOPE REJECTED",
  );
  const neighborCounterKept = await database.query(`
    SELECT sealed_card_count, projected_count, updated_at::text AS updated_at
    FROM agent_accs_day_counter
    WHERE account_id = 202 AND utc_day = DATE '2026-11-16'
  `);
  assert(
    Number(neighborCounterBefore.rows[0]?.n) === 0 &&
      Number(neighborCounterAfterInsert.rows[0]?.n) === 0 &&
      emptyNeighborRow.rows[0]?.completeness === "COMPLETE" &&
      Number(emptyNeighborRow.rows[0]?.admitted_tally) === 0 &&
      Number(emptyNeighborRow.rows[0]?.sealed_card_count) === 0 &&
      Number(emptyNeighborRow.rows[0]?.projected_count) === 0 &&
      Number(emptyNeighborRollup.rows[0]?.tally) === 0 &&
      typeof emptyNeighborPublish.rows[0]?.digest === "string" &&
      Number(neighborCounterSealed.rows[0]?.sealed_card_count) === 1 &&
      Number(neighborCounterKept.rows[0]?.sealed_card_count) === 1 &&
      Number(neighborCounterKept.rows[0]?.projected_count) === 0 &&
      neighborCounterKept.rows[0]?.updated_at ===
        neighborCounterSealed.rows[0]?.updated_at,
    `cross-tenant day counter changed the neighbor fold: ${JSON.stringify({
      before: neighborCounterBefore.rows[0],
      afterInsert: neighborCounterAfterInsert.rows[0],
      publish: emptyNeighborRow.rows[0],
      rollup: emptyNeighborRollup.rows[0],
      sealed: neighborCounterSealed.rows[0],
      kept: neighborCounterKept.rows[0],
    })}`,
  );
  await database.exec(`
    CREATE ROLE accs_counter_scope NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_counter_scope;
    GRANT INSERT, UPDATE ON agent_accs_day_counter TO accs_counter_scope;
  `);
  await database.exec("SET ROLE accs_counter_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      `SELECT set_config('accs.sealing', 'on', true);
       INSERT INTO agent_accs_day_counter (
         account_id, utc_day, sealed_card_count, projected_count, created_at, updated_at
       ) VALUES (
         202, DATE '2026-11-17', 1, 0,
         TIMESTAMPTZ '2026-11-11 00:00:00+00', TIMESTAMPTZ '2026-11-11 00:00:00+00'
       );`,
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      `SELECT set_config('accs.sealing', 'on', true);
       INSERT INTO agent_accs_day_counter (
         account_id, utc_day, sealed_card_count, projected_count, created_at, updated_at
       ) VALUES (
         202, DATE '2026-11-16', 1, 0,
         TIMESTAMPTZ '2026-11-11 00:00:00+00', TIMESTAMPTZ '2026-11-11 00:00:00+00'
       );`,
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await database.exec("SELECT set_config('accs.sealing', 'off', false);");
  }
  await database.exec(`
    SELECT set_config('accs.sealing', 'on', true);
    INSERT INTO agent_accs_day_counter (
      account_id, utc_day, sealed_card_count, projected_count, created_at, updated_at
    ) VALUES (
      101, DATE '2026-11-11', 1, 0,
      TIMESTAMPTZ '2026-11-11 00:00:00+00', TIMESTAMPTZ '2026-11-11 00:00:00+00'
    );
    UPDATE agent_accs_day_counter
    SET sealed_card_count = sealed_card_count + 1,
        updated_at = TIMESTAMPTZ '2026-11-11 00:00:00+00'
    WHERE account_id = 101 AND utc_day = DATE '2026-11-11';
    SELECT set_config('accs.sealing', 'off', true);
    UPDATE agent_accs_day_counter
    SET updated_at = TIMESTAMPTZ '2026-11-11 02:00:00+00'
    WHERE account_id = 101 AND utc_day = DATE '2026-11-11';
  `);
  const sessionCounter = await database.query(`
    SELECT sealed_card_count,
           projected_count,
           updated_at = TIMESTAMPTZ '2026-11-11 02:00:00+00' AS touched
    FROM agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-11-11'
  `);
  await expectRejection(
    `DELETE FROM agent_accs_day_counter
     WHERE account_id = 202 AND utc_day = DATE '2026-11-16'`,
    "DAY COUNTER IMMUTABLE",
  );
  const neighborCounterSurvived = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_day_counter WHERE account_id = 202 AND utc_day = DATE '2026-11-16'",
  );
  assert(
    Number(sessionCounter.rows[0]?.sealed_card_count) === 2 &&
      Number(sessionCounter.rows[0]?.projected_count) === 0 &&
      sessionCounter.rows[0]?.touched === true &&
      Number(neighborCounterSurvived.rows[0]?.n) === 1,
    `session sealing boundary moved: ${JSON.stringify({
      session: sessionCounter.rows[0],
      neighbor: neighborCounterSurvived.rows[0],
    })}`,
  );

  const neighborColumnBefore = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_day_column WHERE account_id = 202 AND utc_day = DATE '2026-11-12'",
  );
  await expectRejection(
    `SELECT set_config('accs.projecting', 'on', true);
     INSERT INTO agent_accs_day_column (
       account_id, utc_day, bucket, tally, updated_at
     ) VALUES (
       202, DATE '2026-11-12', 'ADMITTED', 1, TIMESTAMPTZ '2026-11-12 00:00:00+00'
     );`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `INSERT INTO agent_accs_day_column (
       account_id, utc_day, bucket, tally, updated_at
     ) VALUES (
       202, DATE '2026-11-20', 'ADMITTED', 1, TIMESTAMPTZ '2026-11-12 00:00:00+00'
     )`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec("SELECT set_config('app.account_id', '202', false);");
  const emptyColumnPublish = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      202, '10000000-0000-0000-0000-000000000202', 1, DATE '2026-11-12',
      '50000000-0000-0000-0000-000000000212'
    ) AS digest
  `);
  const emptyColumnRow = await database.query(`
    SELECT completeness::text AS completeness,
           admitted_tally,
           refused_tally,
           omitted_tally
    FROM agent_accs_synopsis
    WHERE account_id = 202 AND utc_day = DATE '2026-11-12'
  `);
  const emptyColumnRollup = await database.query(`
    SELECT coalesce(sum(tally), 0)::int AS tally
    FROM read_agent_accs_rollup(202, DATE '2026-11-12')
  `);
  await database.exec(`
    SELECT set_config('accs.projecting', 'on', true);
    INSERT INTO agent_accs_day_column (
      account_id, utc_day, bucket, tally, updated_at
    ) VALUES (
      202, DATE '2026-11-18', 'ADMITTED', 1, TIMESTAMPTZ '2026-11-12 00:00:00+00'
    );
    SELECT set_config('accs.projecting', 'off', true);
  `);
  const neighborTallyPlanted = await database.query(`
    SELECT tally, updated_at::text AS updated_at
    FROM agent_accs_day_column
    WHERE account_id = 202 AND utc_day = DATE '2026-11-18' AND bucket = 'ADMITTED'
  `);
  await database.exec(`
    SELECT set_config('app.account_id', '101', false);
    SELECT set_config('accs.projecting', 'off', false);
  `);
  await expectRejection(
    `SELECT set_config('accs.projecting', 'on', true);
     UPDATE agent_accs_day_column
     SET tally = tally + 1
     WHERE account_id = 202 AND utc_day = DATE '2026-11-18' AND bucket = 'ADMITTED';`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_day_column
     SET updated_at = TIMESTAMPTZ '2026-11-12 01:00:00+00'
     WHERE account_id = 202 AND utc_day = DATE '2026-11-18' AND bucket = 'ADMITTED'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `SELECT set_config('accs.projecting', 'on', true);
     UPDATE agent_accs_day_column
     SET account_id = 101, utc_day = DATE '2026-11-19', tally = tally + 1
     WHERE account_id = 202 AND utc_day = DATE '2026-11-18' AND bucket = 'ADMITTED';`,
    "TENANT SCOPE REJECTED",
  );
  const neighborTallyKept = await database.query(`
    SELECT tally, updated_at::text AS updated_at
    FROM agent_accs_day_column
    WHERE account_id = 202 AND utc_day = DATE '2026-11-18' AND bucket = 'ADMITTED'
  `);
  const neighborColumnAfter = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_day_column WHERE account_id = 202 AND utc_day = DATE '2026-11-12'",
  );
  assert(
    Number(neighborColumnBefore.rows[0]?.n) === 0 &&
      Number(neighborColumnAfter.rows[0]?.n) === 0 &&
      emptyColumnRow.rows[0]?.completeness === "COMPLETE" &&
      Number(emptyColumnRow.rows[0]?.admitted_tally) === 0 &&
      Number(emptyColumnRow.rows[0]?.refused_tally) === 0 &&
      Number(emptyColumnRow.rows[0]?.omitted_tally) === 0 &&
      Number(emptyColumnRollup.rows[0]?.tally) === 0 &&
      typeof emptyColumnPublish.rows[0]?.digest === "string" &&
      Number(neighborTallyPlanted.rows[0]?.tally) === 1 &&
      Number(neighborTallyKept.rows[0]?.tally) === 1 &&
      neighborTallyKept.rows[0]?.updated_at ===
        neighborTallyPlanted.rows[0]?.updated_at,
    `cross-tenant columnar write changed the neighbor fold: ${JSON.stringify({
      before: neighborColumnBefore.rows[0],
      after: neighborColumnAfter.rows[0],
      publish: emptyColumnRow.rows[0],
      rollup: emptyColumnRollup.rows[0],
      planted: neighborTallyPlanted.rows[0],
      kept: neighborTallyKept.rows[0],
    })}`,
  );
  await expectRejection(
    `DELETE FROM agent_accs_day_column
     WHERE account_id = 202 AND utc_day = DATE '2026-11-18' AND bucket = 'ADMITTED'`,
    "COLUMN TALLY REJECTED",
  );
  const neighborColumnSurvived = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_day_column WHERE account_id = 202 AND utc_day = DATE '2026-11-18'",
  );
  await database.exec(`
    CREATE ROLE accs_column_scope NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_column_scope;
    GRANT INSERT, UPDATE ON agent_accs_day_column TO accs_column_scope;
  `);
  await database.exec("SET ROLE accs_column_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      `SELECT set_config('accs.projecting', 'on', true);
       INSERT INTO agent_accs_day_column (
         account_id, utc_day, bucket, tally, updated_at
       ) VALUES (
         202, DATE '2026-11-19', 'ADMITTED', 1, TIMESTAMPTZ '2026-11-12 00:00:00+00'
       );`,
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      `SELECT set_config('accs.projecting', 'on', true);
       INSERT INTO agent_accs_day_column (
         account_id, utc_day, bucket, tally, updated_at
       ) VALUES (
         202, DATE '2026-11-18', 'REFUSED', 1, TIMESTAMPTZ '2026-11-12 00:00:00+00'
       );`,
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await database.exec("SELECT set_config('accs.projecting', 'off', false);");
  }
  await database.exec(`
    SELECT set_config('accs.projecting', 'on', true);
    INSERT INTO agent_accs_day_column (
      account_id, utc_day, bucket, tally, updated_at
    ) VALUES (
      101, DATE '2026-11-12', 'ADMITTED', 1, TIMESTAMPTZ '2026-11-12 00:00:00+00'
    );
    UPDATE agent_accs_day_column
    SET utc_day = DATE '2026-11-13',
        bucket = 'REFUSED',
        tally = tally + 1,
        updated_at = TIMESTAMPTZ '2026-11-12 03:00:00+00'
    WHERE account_id = 101 AND utc_day = DATE '2026-11-12' AND bucket = 'ADMITTED';
    SELECT set_config('accs.projecting', 'off', true);
  `);
  const movedColumn = await database.query(`
    SELECT utc_day::text AS utc_day, bucket::text AS bucket, tally
    FROM agent_accs_day_column
    WHERE account_id = 101 AND utc_day = DATE '2026-11-13' AND bucket = 'REFUSED'
  `);
  const movedColumnLeft = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_day_column WHERE account_id = 101 AND utc_day = DATE '2026-11-12'",
  );
  await expectRejection(
    `SELECT set_config('accs.projecting', 'on', true);
     UPDATE agent_accs_day_column
     SET account_id = 202, tally = tally + 1
     WHERE account_id = 101 AND utc_day = DATE '2026-11-13' AND bucket = 'REFUSED';`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `SELECT set_config('accs.projecting', 'on', true);
     INSERT INTO agent_accs_day_column (
       account_id, utc_day, bucket, tally, updated_at
     ) VALUES (
       101, DATE '2026-11-14', 'ADMITTED', 2, TIMESTAMPTZ '2026-11-12 00:00:00+00'
     );`,
    "COLUMN TALLY REJECTED",
  );
  const sessionColumnKept = await database.query(`
    SELECT tally
    FROM agent_accs_day_column
    WHERE account_id = 101 AND utc_day = DATE '2026-11-13' AND bucket = 'REFUSED'
  `);
  assert(
    Number(neighborColumnSurvived.rows[0]?.n) === 1 &&
      movedColumn.rows[0]?.utc_day === "2026-11-13" &&
      movedColumn.rows[0]?.bucket === "REFUSED" &&
      Number(movedColumn.rows[0]?.tally) === 2 &&
      Number(movedColumnLeft.rows[0]?.n) === 0 &&
      Number(sessionColumnKept.rows[0]?.tally) === 2,
    `session projecting boundary moved: ${JSON.stringify({
      neighbor: neighborColumnSurvived.rows[0],
      moved: movedColumn.rows[0],
      left: movedColumnLeft.rows[0],
      kept: sessionColumnKept.rows[0],
    })}`,
  );

  await database.exec(`
    SELECT set_config('app.account_id', '202', false);
    SELECT set_config('accs.projecting', 'off', false);
    SELECT set_config('accs.publishing', 'off', false);
    SELECT open_agent_accs_session(
      202, '20000000-0000-0000-0000-000000000220',
      '10000000-0000-0000-0000-000000000202', 1, 'principal:operator-202'
    );
    ${cardInsert({
      day: "2026-11-20",
      consumer: "principal:consumer-ledger-202",
      cardId: "40000000-0000-0000-0000-000000000220",
      account: 202,
      reader: "principal:reader-202",
    })}
    SELECT set_config('app.account_id', '101', false);
  `);
  const ledgerInsert = (account, day, consumer, cardId, bucket) => `
    INSERT INTO agent_accs_projection_ledger (
      account_id, utc_day, consumer_principal_id, ack_hold_card_id, bucket, projected_at
    ) VALUES (
      ${account}, DATE '${day}', '${consumer}', '${cardId}', '${bucket}',
      TIMESTAMPTZ '2026-11-14 00:00:00+00'
    );
  `;
  const neighborLedgerBefore = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_projection_ledger WHERE account_id = 202 AND utc_day = DATE '2026-11-20'",
  );
  await expectRejection(
    `SELECT set_config('accs.projecting', 'on', true);
     ${ledgerInsert(202, "2026-11-20", "principal:consumer-ledger-202", "40000000-0000-0000-0000-000000000220", "REFUSED")}`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `SELECT set_config('accs.projecting', 'off', true);
     ${ledgerInsert(202, "2026-11-20", "principal:consumer-ledger-202", "40000000-0000-0000-0000-000000000220", "REFUSED")}`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `SELECT set_config('accs.projecting', 'on', true);
     ${ledgerInsert(202, "2026-11-22", "principal:consumer-ledger-missing", "40000000-0000-0000-0000-000000000222", "ADMITTED")}`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `SELECT set_config('accs.projecting', 'on', true);
     ${ledgerInsert(303, "2026-11-20", "principal:consumer-ledger-202", "40000000-0000-0000-0000-000000000220", "ADMITTED")}`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    CREATE ROLE accs_ledger_scope NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_ledger_scope;
    GRANT INSERT ON agent_accs_projection_ledger TO accs_ledger_scope;
  `);
  await database.exec("SET ROLE accs_ledger_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      `SELECT set_config('accs.projecting', 'on', true);
       ${ledgerInsert(202, "2026-11-20", "principal:consumer-ledger-202", "40000000-0000-0000-0000-000000000220", "REFUSED")}`,
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      `SELECT set_config('accs.projecting', 'on', true);
       ${ledgerInsert(303, "2026-11-20", "principal:consumer-ledger-none", "40000000-0000-0000-0000-000000000303", "ADMITTED")}`,
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '202', false);");
    await database.exec("SELECT set_config('accs.projecting', 'off', false);");
  }
  const neighborLedgerAfter = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_projection_ledger WHERE account_id = 202 AND utc_day = DATE '2026-11-20'",
  );
  const neighborProject = await database.query(`
    SELECT project_agent_accs_card(
      202, '20000000-0000-0000-0000-000000000220', DATE '2026-11-20',
      'principal:consumer-ledger-202'
    ) AS bucket
  `);
  const neighborLedgerBucket = await database.query(`
    SELECT bucket::text AS bucket
    FROM agent_accs_projection_ledger
    WHERE account_id = 202 AND utc_day = DATE '2026-11-20'
  `);
  const neighborLedgerCounter = await database.query(`
    SELECT sealed_card_count, projected_count
    FROM agent_accs_day_counter
    WHERE account_id = 202 AND utc_day = DATE '2026-11-20'
  `);
  const neighborLedgerColumn = await database.query(`
    SELECT bucket::text AS bucket, tally
    FROM agent_accs_day_column
    WHERE account_id = 202 AND utc_day = DATE '2026-11-20'
  `);
  const neighborLedgerPublish = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      202, '10000000-0000-0000-0000-000000000202', 1, DATE '2026-11-20',
      '50000000-0000-0000-0000-000000000220'
    ) AS digest
  `);
  const neighborLedgerSynopsis = await database.query(`
    SELECT completeness::text AS completeness, admitted_tally, refused_tally, omitted_tally
    FROM agent_accs_synopsis
    WHERE account_id = 202 AND utc_day = DATE '2026-11-20'
  `);
  const neighborLedgerRollup = await database.query(`
    SELECT coalesce(sum(tally), 0)::int AS tally
    FROM read_agent_accs_rollup(202, DATE '2026-11-20')
  `);
  assert(
    Number(neighborLedgerBefore.rows[0]?.n) === 0 &&
      Number(neighborLedgerAfter.rows[0]?.n) === 0 &&
      neighborProject.rows[0]?.bucket === "ADMITTED" &&
      neighborLedgerBucket.rows[0]?.bucket === "ADMITTED" &&
      Number(neighborLedgerCounter.rows[0]?.sealed_card_count) === 1 &&
      Number(neighborLedgerCounter.rows[0]?.projected_count) === 1 &&
      neighborLedgerColumn.rows.length === 1 &&
      neighborLedgerColumn.rows[0]?.bucket === "ADMITTED" &&
      Number(neighborLedgerColumn.rows[0]?.tally) === 1 &&
      neighborLedgerSynopsis.rows[0]?.completeness === "COMPLETE" &&
      Number(neighborLedgerSynopsis.rows[0]?.admitted_tally) === 1 &&
      Number(neighborLedgerSynopsis.rows[0]?.refused_tally) === 0 &&
      Number(neighborLedgerSynopsis.rows[0]?.omitted_tally) === 0 &&
      Number(neighborLedgerRollup.rows[0]?.tally) === 1 &&
      typeof neighborLedgerPublish.rows[0]?.digest === "string",
    `cross-tenant ledger write changed the neighbor fold: ${JSON.stringify({
      before: neighborLedgerBefore.rows[0],
      after: neighborLedgerAfter.rows[0],
      project: neighborProject.rows[0],
      ledger: neighborLedgerBucket.rows[0],
      counter: neighborLedgerCounter.rows[0],
      column: neighborLedgerColumn.rows,
      synopsis: neighborLedgerSynopsis.rows[0],
      rollup: neighborLedgerRollup.rows[0],
    })}`,
  );
  await database.exec("SELECT set_config('app.account_id', '101', false);");
  await expectRejection(
    `UPDATE agent_accs_projection_ledger
     SET bucket = 'REFUSED'
     WHERE account_id = 202 AND utc_day = DATE '2026-11-20'`,
    "PROJECTION LEDGER IMMUTABLE",
  );
  await expectRejection(
    `DELETE FROM agent_accs_projection_ledger
     WHERE account_id = 202 AND utc_day = DATE '2026-11-20'`,
    "PROJECTION LEDGER IMMUTABLE",
  );
  const neighborLedgerKept = await database.query(`
    SELECT bucket::text AS bucket
    FROM agent_accs_projection_ledger
    WHERE account_id = 202 AND utc_day = DATE '2026-11-20'
  `);
  await database.exec(`
    SELECT set_config('app.account_id', '101', false);
    SELECT set_config('accs.projecting', 'off', false);
    ${cardInsert({
      day: "2026-11-21",
      consumer: "principal:consumer-ledger-101",
      cardId: "40000000-0000-0000-0000-000000000221",
    })}
    SELECT set_config('accs.projecting', 'on', true);
    ${ledgerInsert(101, "2026-11-21", "principal:consumer-ledger-101", "40000000-0000-0000-0000-000000000221", "ADMITTED")}
    SELECT set_config('accs.projecting', 'off', true);
  `);
  await expectRejection(
    `UPDATE agent_accs_projection_ledger
     SET bucket = 'REFUSED'
     WHERE account_id = 101 AND utc_day = DATE '2026-11-21'`,
    "PROJECTION LEDGER IMMUTABLE",
  );
  await expectRejection(
    `DELETE FROM agent_accs_projection_ledger
     WHERE account_id = 101 AND utc_day = DATE '2026-11-21'`,
    "PROJECTION LEDGER IMMUTABLE",
  );
  const sessionLedgerKept = await database.query(`
    SELECT bucket::text AS bucket
    FROM agent_accs_projection_ledger
    WHERE account_id = 101 AND utc_day = DATE '2026-11-21'
  `);
  assert(
    neighborLedgerKept.rows[0]?.bucket === "ADMITTED" &&
      sessionLedgerKept.rows[0]?.bucket === "ADMITTED",
    `session ledger boundary moved: ${JSON.stringify({
      neighbor: neighborLedgerKept.rows[0],
      session: sessionLedgerKept.rows[0],
    })}`,
  );

  const auditPlant = (account, digest, entity) => `
    INSERT INTO agent_accs_audit_event (
      account_id, seq, utc_day, event_kind, entity_key, prev_digest, digest, created_at
    ) VALUES (
      ${account}, 1, DATE '2026-11-15', 'CARD_PROJECTED', '${entity}', NULL, '${digest}',
      TIMESTAMPTZ '2026-11-15 00:00:00+00'
    );
  `;
  const plantedDigest = await database.query(
    "SELECT accs_audit_digest(NULL, 'CARD_PROJECTED', 'planted|ADMITTED', 1) AS digest",
  );
  const planted = plantedDigest.rows[0]?.digest;
  const neighborAuditBefore = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_audit_event WHERE account_id = 404",
  );
  const chainedAuditBefore = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_audit_event WHERE account_id = 202",
  );
  await expectRejection(
    `SELECT set_config('accs.auditing', 'on', true);
     ${auditPlant(404, planted, "planted|ADMITTED")}`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `SELECT set_config('accs.auditing', 'off', true);
     ${auditPlant(404, planted, "planted|ADMITTED")}`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `SELECT set_config('accs.auditing', 'on', true);
     ${auditPlant(404, "f".repeat(32), "planted|ADMITTED")}`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `SELECT set_config('accs.auditing', 'on', true);
     ${auditPlant(303, planted, "planted|ADMITTED")}`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `DO $$
     DECLARE
       v_prev TEXT;
       v_seq BIGINT;
       v_digest TEXT;
     BEGIN
       PERFORM set_config('accs.auditing', 'on', true);
       SELECT digest, seq INTO v_prev, v_seq
       FROM agent_accs_audit_event
       WHERE account_id = 202
       ORDER BY seq DESC
       LIMIT 1;
       v_seq := COALESCE(v_seq, 0) + 1;
       v_digest := accs_audit_digest(v_prev, 'CARD_PROJECTED', 'planted|ADMITTED', v_seq);
       INSERT INTO agent_accs_audit_event (
         account_id, seq, utc_day, event_kind, entity_key, prev_digest, digest, created_at
       ) VALUES (
         202, v_seq, DATE '2026-11-15', 'CARD_PROJECTED', 'planted|ADMITTED', v_prev,
         v_digest, TIMESTAMPTZ '2026-11-15 00:00:00+00'
       );
     END $$;`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    CREATE ROLE accs_audit_scope NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_audit_scope;
    GRANT INSERT ON agent_accs_audit_event TO accs_audit_scope;
  `);
  await database.exec("SET ROLE accs_audit_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      `SELECT set_config('accs.auditing', 'on', true);
       ${auditPlant(404, planted, "planted|ADMITTED")}`,
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      `SELECT set_config('accs.auditing', 'on', true);
       ${auditPlant(303, planted, "planted|ADMITTED")}`,
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await database.exec("SELECT set_config('accs.auditing', 'off', false);");
  }
  const neighborAuditAfter = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_audit_event WHERE account_id = 404",
  );
  const chainedAuditAfter = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_audit_event WHERE account_id = 202",
  );
  await database.exec(`
    SELECT set_config('app.account_id', '404', false);
    SELECT set_config(
      'accs.audit_ticket',
      accs_audit_ticket(404, DATE '2026-11-15', 'CARD_PROJECTED', 'real|ADMITTED'),
      true
    );
    SELECT accs_append_audit(404, DATE '2026-11-15', 'CARD_PROJECTED', 'real|ADMITTED');
  `);
  const neighborAuditChain = await database.query(`
    SELECT seq, entity_key, prev_digest IS NULL AS genesis
    FROM agent_accs_audit_event
    WHERE account_id = 404
    ORDER BY seq
  `);
  await database.exec(`
    SELECT set_config('app.account_id', '101', false);
    SELECT set_config('accs.auditing', 'off', false);
    DO $$
    DECLARE
      v_prev TEXT;
      v_seq BIGINT;
      v_digest TEXT;
    BEGIN
      PERFORM set_config('accs.auditing', 'on', true);
      SELECT digest, seq INTO v_prev, v_seq
      FROM agent_accs_audit_event
      WHERE account_id = 101
      ORDER BY seq DESC
      LIMIT 1;
      v_seq := COALESCE(v_seq, 0) + 1;
      v_digest := accs_audit_digest(v_prev, 'CARD_PROJECTED', 'session-plant|ADMITTED', v_seq);
      INSERT INTO agent_accs_audit_event (
        account_id, seq, utc_day, event_kind, entity_key, prev_digest, digest, created_at
      ) VALUES (
        101, v_seq, DATE '2026-11-15', 'CARD_PROJECTED', 'session-plant|ADMITTED', v_prev,
        v_digest, TIMESTAMPTZ '2026-11-15 00:00:00+00'
      );
      PERFORM set_config('accs.auditing', 'off', true);
    END $$;
  `);
  const sessionAuditPlant = await database.query(`
    SELECT seq, prev_digest IS NOT NULL AS linked
    FROM agent_accs_audit_event
    WHERE account_id = 101 AND entity_key = 'session-plant|ADMITTED'
  `);
  await expectRejection(
    `UPDATE agent_accs_audit_event
     SET entity_key = 'forged'
     WHERE account_id = 404 AND seq = 1`,
    "AUDIT CHAIN IMMUTABLE",
  );
  await expectRejection(
    `DELETE FROM agent_accs_audit_event WHERE account_id = 404 AND seq = 1`,
    "AUDIT CHAIN IMMUTABLE",
  );
  await expectRejection(
    `DO $$
     BEGIN
       PERFORM set_config('accs.auditing', 'on', true);
       UPDATE agent_accs_audit_event
       SET entity_key = 'forged'
       WHERE account_id = 404 AND seq = 1;
     END $$;`,
    "AUDIT CHAIN IMMUTABLE",
  );
  await expectRejection(
    `UPDATE agent_accs_audit_event
     SET entity_key = 'forged'
     WHERE account_id = 101 AND entity_key = 'session-plant|ADMITTED'`,
    "AUDIT CHAIN IMMUTABLE",
  );
  await expectRejection(
    `DELETE FROM agent_accs_audit_event
     WHERE account_id = 101 AND entity_key = 'session-plant|ADMITTED'`,
    "AUDIT CHAIN IMMUTABLE",
  );
  const neighborAuditKept = await database.query(`
    SELECT seq, entity_key, prev_digest IS NULL AS genesis
    FROM agent_accs_audit_event
    WHERE account_id = 404
    ORDER BY seq
  `);
  const sessionAuditKept = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_audit_event
    WHERE account_id = 101 AND entity_key = 'session-plant|ADMITTED'
  `);
  assert(
    planted.length === 32 &&
      Number(neighborAuditBefore.rows[0]?.n) === 0 &&
      Number(neighborAuditAfter.rows[0]?.n) === 0 &&
      Number(chainedAuditAfter.rows[0]?.n) === Number(chainedAuditBefore.rows[0]?.n) &&
      neighborAuditChain.rows.length === 1 &&
      Number(neighborAuditChain.rows[0]?.seq) === 1 &&
      neighborAuditChain.rows[0]?.entity_key === "real|ADMITTED" &&
      neighborAuditChain.rows[0]?.genesis === true &&
      Number(sessionAuditPlant.rows[0]?.seq) > 0 &&
      sessionAuditPlant.rows[0]?.linked === true &&
      neighborAuditKept.rows.length === 1 &&
      neighborAuditKept.rows[0]?.entity_key === "real|ADMITTED" &&
      neighborAuditKept.rows[0]?.genesis === true &&
      Number(sessionAuditKept.rows[0]?.n) === 1,
    `cross-tenant audit write changed the neighbor chain: ${JSON.stringify({
      planted,
      before: neighborAuditBefore.rows[0],
      after: neighborAuditAfter.rows[0],
      chainedBefore: chainedAuditBefore.rows[0],
      chainedAfter: chainedAuditAfter.rows[0],
      chain: neighborAuditChain.rows,
      session: sessionAuditPlant.rows[0],
      kept: neighborAuditKept.rows,
      sessionKept: sessionAuditKept.rows[0],
    })}`,
  );

  const embeddingProtectDef = await database.query(`
    SELECT pg_get_functiondef(oid) AS def
    FROM pg_proc
    WHERE proname = 'protect_agent_accs_profile_embedding'
  `);
  const embeddingProtectBody = embeddingProtectDef.rows[0]?.def ?? "";
  const embeddingScopeAt = embeddingProtectBody.indexOf(
    "NEW.account_id IS DISTINCT FROM",
  );
  const embeddingHashReadAt = embeddingProtectBody.indexOf(
    "FROM public.agent_accs_profile",
  );
  const embeddingTrigger = await database.query(`
    SELECT pg_get_triggerdef(oid) AS def
    FROM pg_trigger
    WHERE tgname = 'protect_agent_accs_profile_embedding_row'
      AND NOT tgisinternal
  `);
  const embeddingTriggerDef = embeddingTrigger.rows[0]?.def ?? "";
  assert(
    embeddingScopeAt !== -1 &&
      embeddingHashReadAt !== -1 &&
      embeddingScopeAt < embeddingHashReadAt &&
      embeddingProtectBody.includes("TG_OP = 'DELETE'") &&
      embeddingTriggerDef.includes("DELETE"),
    "embedding trigger must reject a foreign account before the profile read",
  );
  await database.exec(`
    SELECT set_config('app.account_id', '202', false);
    INSERT INTO agent_accs_profile_embedding (
      account_id, profile_id, profile_version, embedding_model, embedding_dims,
      embedding, definition_hash, source_watermark, updated_at
    ) VALUES (
      202, '10000000-0000-0000-0000-000000000202', 1,
      'reference-synopsis-tags-v1', 4, '[1,0,0,0]',
      '${"e".repeat(32)}', 'ack-hold-card-seal', TIMESTAMPTZ '2026-11-16 00:00:00+00'
    );
    SELECT set_config('app.account_id', '101', false);
  `);
  const neighborEmbeddingBefore = await database.query(`
    SELECT embedding::text AS embedding, definition_hash
    FROM agent_accs_profile_embedding
    WHERE account_id = 202
      AND profile_id = '10000000-0000-0000-0000-000000000202'
  `);
  const embeddingInsert = (account, profileId, vectorLiteral, hash) => `
    INSERT INTO agent_accs_profile_embedding (
      account_id, profile_id, profile_version, embedding_model, embedding_dims,
      embedding, definition_hash, source_watermark, updated_at
    ) VALUES (
      ${account}, '${profileId}', 1,
      'reference-synopsis-tags-v1', 4, '${vectorLiteral}',
      '${hash}', 'ack-hold-card-seal', TIMESTAMPTZ '2026-11-16 00:00:00+00'
    );
  `;
  await expectRejection(
    `UPDATE agent_accs_profile_embedding
     SET embedding = '[0,1,0,0]'
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_profile_embedding
     SET definition_hash = '${"b".repeat(32)}'
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_profile_embedding
     SET account_id = 101
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `DELETE FROM agent_accs_profile_embedding
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    embeddingInsert(
      202,
      "10000000-0000-0000-0000-000000000202",
      "[0,0,1,0]",
      "e".repeat(32),
    ),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    embeddingInsert(
      202,
      "10000000-0000-0000-0000-000000000203",
      "[0,0,1,0]",
      "b".repeat(32),
    ),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    embeddingInsert(
      303,
      "10000000-0000-0000-0000-000000000303",
      "[0,0,0,1]",
      "e".repeat(32),
    ),
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    CREATE ROLE accs_embedding_scope NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_embedding_scope;
    GRANT SELECT ON agent_accs_profile TO accs_embedding_scope;
    GRANT INSERT, UPDATE, DELETE ON agent_accs_profile_embedding TO accs_embedding_scope;
  `);
  await database.exec("SET ROLE accs_embedding_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      embeddingInsert(
        202,
        "10000000-0000-0000-0000-000000000202",
        "[0,0,1,0]",
        "e".repeat(32),
      ),
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      embeddingInsert(
        303,
        "10000000-0000-0000-0000-000000000303",
        "[0,0,0,1]",
        "e".repeat(32),
      ),
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  const neighborEmbeddingKept = await database.query(`
    SELECT embedding::text AS embedding, definition_hash
    FROM agent_accs_profile_embedding
    WHERE account_id = 202
      AND profile_id = '10000000-0000-0000-0000-000000000202'
  `);
  await database.exec("SELECT set_config('app.account_id', '202', false);");
  const neighborEmbeddingRead = await database.query(`
    SELECT e.profile_id::text AS profile_id,
           e.embedding::text AS embedding,
           e.definition_hash AS embedding_hash,
           p.definition_hash AS approved_hash
    FROM agent_accs_profile_embedding AS e
    JOIN agent_accs_profile AS p
      ON p.account_id = e.account_id
     AND p.profile_id = e.profile_id
     AND p.profile_version = e.profile_version
    WHERE e.account_id = 202
    ORDER BY e.embedding <-> '[1,0,0,0]'
    LIMIT 1
  `);
  await database.exec("SELECT set_config('app.account_id', '101', false);");
  await expectRejection(
    `UPDATE agent_accs_profile_embedding
     SET account_id = 202
     WHERE account_id = 101
       AND profile_id = '10000000-0000-0000-0000-000000000001'`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    UPDATE agent_accs_profile_embedding
    SET profile_id = '10000000-0000-0000-0000-000000000002',
        definition_hash = '${"c".repeat(32)}',
        embedding = '[0.2,0.2,0.2,0.4]'
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000001'
  `);
  await expectRejection(
    `UPDATE agent_accs_profile_embedding
     SET definition_hash = '${"b".repeat(32)}'
     WHERE account_id = 101
       AND profile_id = '10000000-0000-0000-0000-000000000002'`,
    "DEFINITION HASH REJECTED",
  );
  await database.exec(`
    UPDATE agent_accs_profile_embedding
    SET embedding = '[0.5,0.5,0,0]'
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000002';
    DELETE FROM agent_accs_profile_embedding
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000002';
  `);
  const sessionEmbeddingGone = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_profile_embedding WHERE account_id = 101",
  );
  const neighborEmbeddingSurvived = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_profile_embedding WHERE account_id = 202",
  );
  await database.exec("TRUNCATE agent_accs_profile_embedding");
  const embeddingAfterTruncate = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_profile_embedding",
  );
  assert(
    neighborEmbeddingBefore.rows[0]?.embedding === "[1,0,0,0]" &&
      neighborEmbeddingBefore.rows[0]?.definition_hash === "e".repeat(32) &&
      neighborEmbeddingKept.rows[0]?.embedding === "[1,0,0,0]" &&
      neighborEmbeddingKept.rows[0]?.definition_hash === "e".repeat(32) &&
      neighborEmbeddingRead.rows[0]?.profile_id ===
        "10000000-0000-0000-0000-000000000202" &&
      neighborEmbeddingRead.rows[0]?.embedding === "[1,0,0,0]" &&
      neighborEmbeddingRead.rows[0]?.embedding_hash === "e".repeat(32) &&
      neighborEmbeddingRead.rows[0]?.approved_hash === "e".repeat(32) &&
      Number(sessionEmbeddingGone.rows[0]?.n) === 0 &&
      Number(neighborEmbeddingSurvived.rows[0]?.n) === 1 &&
      Number(embeddingAfterTruncate.rows[0]?.n) === 0,
    `cross-tenant embedding write changed the neighbor hit: ${JSON.stringify({
      before: neighborEmbeddingBefore.rows[0],
      kept: neighborEmbeddingKept.rows[0],
      read: neighborEmbeddingRead.rows[0],
      session: sessionEmbeddingGone.rows[0],
      survived: neighborEmbeddingSurvived.rows[0],
      truncated: embeddingAfterTruncate.rows[0],
    })}`,
  );

  const evidenceProtectDef = await database.query(`
    SELECT pg_get_functiondef(oid) AS def
    FROM pg_proc
    WHERE proname = 'protect_agent_accs_authorization_evidence'
  `);
  const evidenceProtectBody = evidenceProtectDef.rows[0]?.def ?? "";
  const evidenceScopeAt = evidenceProtectBody.indexOf(
    "NEW.account_id IS DISTINCT FROM",
  );
  const evidenceOldScopeAt = evidenceProtectBody.indexOf(
    "OLD.account_id IS DISTINCT FROM",
  );
  const evidenceImmutableAt = evidenceProtectBody.indexOf("EVIDENCE IMMUTABLE");
  const evidenceTrigger = await database.query(`
    SELECT pg_get_triggerdef(oid) AS def
    FROM pg_trigger
    WHERE tgname = 'protect_agent_accs_authorization_evidence_row'
      AND NOT tgisinternal
  `);
  const evidenceTriggerDef = evidenceTrigger.rows[0]?.def ?? "";
  assert(
    evidenceScopeAt !== -1 &&
      evidenceOldScopeAt !== -1 &&
      evidenceImmutableAt !== -1 &&
      evidenceScopeAt < evidenceImmutableAt &&
      evidenceOldScopeAt < evidenceImmutableAt &&
      !evidenceProtectBody.includes("FROM agent_accs_") &&
      evidenceProtectBody.indexOf("set_config") > evidenceImmutableAt &&
      evidenceProtectBody.includes("RETURN OLD") &&
      evidenceTriggerDef.includes("INSERT") &&
      evidenceTriggerDef.includes("UPDATE") &&
      evidenceTriggerDef.includes("DELETE"),
    "evidence trigger must reject a foreign account before the principal check and pin a key change",
  );
  const neighborEvidenceBefore = await database.query(`
    SELECT principal_id, evidence_digest, count(*)::int AS n
    FROM agent_accs_authorization_evidence
    WHERE account_id = 202
    GROUP BY principal_id, evidence_digest
  `);
  const evidenceInsert = (account, evidenceId, principal, digest) => `
    INSERT INTO agent_accs_authorization_evidence (
      account_id, evidence_id, principal_id, evidence_digest, created_at
    ) VALUES (
      ${account}, '${evidenceId}', '${principal}',
      '${digest}', TIMESTAMPTZ '2026-11-18 00:00:00+00'
    );
  `;
  await expectRejection(
    evidenceInsert(
      202,
      "30000000-0000-0000-0000-000000000218",
      "principal:planted",
      "a".repeat(32),
    ),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    evidenceInsert(
      303,
      "30000000-0000-0000-0000-000000000303",
      "principal:missing",
      "a".repeat(32),
    ),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_authorization_evidence
     SET evidence_digest = '${"c".repeat(32)}'
     WHERE account_id = 202
       AND evidence_id = '30000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_authorization_evidence
     SET created_at = TIMESTAMPTZ '2026-11-19 00:00:00+00'
     WHERE account_id = 202
       AND evidence_id = '30000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_authorization_evidence
     SET account_id = 101
     WHERE account_id = 202
       AND evidence_id = '30000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_authorization_evidence
     SET principal_id = 'principal:forged',
         evidence_digest = '${"c".repeat(32)}'
     WHERE account_id = 202
       AND evidence_id = '30000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    CREATE ROLE accs_evidence_scope NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_evidence_scope;
    GRANT INSERT ON agent_accs_authorization_evidence TO accs_evidence_scope;
  `);
  await database.exec("SET ROLE accs_evidence_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      evidenceInsert(
        202,
        "30000000-0000-0000-0000-000000000218",
        "principal:planted",
        "a".repeat(32),
      ),
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      evidenceInsert(
        303,
        "30000000-0000-0000-0000-000000000303",
        "principal:missing",
        "a".repeat(32),
      ),
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  const sessionEvidenceBefore = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_authorization_evidence WHERE account_id = 101",
  );
  await database.exec(
    evidenceInsert(
      101,
      "30000000-0000-0000-0000-000000000118",
      "principal:operator",
      "c".repeat(32),
    ),
  );
  await database.exec(`
    UPDATE agent_accs_authorization_evidence
    SET evidence_digest = '${"d".repeat(32)}',
        created_at = TIMESTAMPTZ '2026-11-18 01:00:00+00'
    WHERE account_id = 101
      AND evidence_id = '30000000-0000-0000-0000-000000000118'
  `);
  await expectRejection(
    `UPDATE agent_accs_authorization_evidence
     SET principal_id = 'principal:forged'
     WHERE account_id = 101
       AND evidence_id = '30000000-0000-0000-0000-000000000118'`,
    "EVIDENCE IMMUTABLE",
  );
  await expectRejection(
    `UPDATE agent_accs_authorization_evidence
     SET account_id = 202
     WHERE account_id = 101
       AND evidence_id = '30000000-0000-0000-0000-000000000118'`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    DELETE FROM agent_accs_authorization_evidence
    WHERE account_id = 101
      AND evidence_id = '30000000-0000-0000-0000-000000000118'
  `);
  const sessionEvidenceAfter = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_authorization_evidence WHERE account_id = 101",
  );
  const neighborEvidenceKept = await database.query(`
    SELECT principal_id, evidence_digest, count(*)::int AS n
    FROM agent_accs_authorization_evidence
    WHERE account_id = 202
    GROUP BY principal_id, evidence_digest
  `);
  await database.exec("SELECT set_config('app.account_id', '202', false);");
  const neighborEvidenceRead = await database.query(`
    SELECT principal_id, evidence_digest
    FROM agent_accs_authorization_evidence
    WHERE account_id = 202
      AND evidence_id = '30000000-0000-0000-0000-000000000202'
  `);
  await database.exec("SELECT set_config('app.account_id', '101', false);");
  assert(
    neighborEvidenceBefore.rows.length === 1 &&
      neighborEvidenceBefore.rows[0]?.principal_id === "principal:operator-202" &&
      neighborEvidenceBefore.rows[0]?.evidence_digest === "b".repeat(32) &&
      Number(neighborEvidenceBefore.rows[0]?.n) === 1 &&
      neighborEvidenceKept.rows.length === 1 &&
      neighborEvidenceKept.rows[0]?.principal_id === "principal:operator-202" &&
      neighborEvidenceKept.rows[0]?.evidence_digest === "b".repeat(32) &&
      Number(neighborEvidenceKept.rows[0]?.n) === 1 &&
      neighborEvidenceRead.rows[0]?.principal_id === "principal:operator-202" &&
      neighborEvidenceRead.rows[0]?.evidence_digest === "b".repeat(32) &&
      Number(sessionEvidenceBefore.rows[0]?.n) ===
        Number(sessionEvidenceAfter.rows[0]?.n),
    `cross-tenant evidence insert changed the neighbor principal: ${JSON.stringify({
      before: neighborEvidenceBefore.rows[0],
      kept: neighborEvidenceKept.rows[0],
      read: neighborEvidenceRead.rows[0],
      sessionBefore: sessionEvidenceBefore.rows[0],
      sessionAfter: sessionEvidenceAfter.rows[0],
    })}`,
  );

  const procedureProtectDef = await database.query(`
    SELECT pg_get_functiondef(oid) AS def
    FROM pg_proc
    WHERE proname = 'protect_agent_accs_procedure'
  `);
  const procedureProtectBody = procedureProtectDef.rows[0]?.def ?? "";
  const procedureScopeAt = procedureProtectBody.indexOf(
    "NEW.account_id IS DISTINCT FROM",
  );
  const procedureOldScopeAt = procedureProtectBody.indexOf(
    "OLD.account_id IS DISTINCT FROM",
  );
  const procedureImmutableAt = procedureProtectBody.indexOf(
    "PROCEDURE IMMUTABLE",
  );
  const procedureTrigger = await database.query(`
    SELECT pg_get_triggerdef(oid) AS def
    FROM pg_trigger
    WHERE tgname = 'protect_agent_accs_procedure_row'
      AND NOT tgisinternal
  `);
  const procedureTriggerDef = procedureTrigger.rows[0]?.def ?? "";
  assert(
    procedureScopeAt !== -1 &&
      procedureOldScopeAt !== -1 &&
      procedureImmutableAt !== -1 &&
      procedureScopeAt < procedureImmutableAt &&
      procedureOldScopeAt < procedureImmutableAt &&
      !procedureProtectBody.includes("FROM agent_accs_") &&
      procedureTriggerDef.includes("INSERT") &&
      procedureTriggerDef.includes("UPDATE") &&
      procedureTriggerDef.includes("DELETE"),
    "procedure trigger must reject a foreign account before the immutability check",
  );
  const neighborProcedureBefore = await database.query(`
    SELECT procedure_version, instruction_text, instruction_digest,
           created_at, engine_executes_instruction
    FROM agent_accs_procedure
    WHERE account_id = 202
    ORDER BY procedure_version
  `);
  const procedureInsert = (account, version, text, digest) => `
    INSERT INTO agent_accs_procedure (
      account_id, procedure_ref, procedure_version, instruction_text,
      instruction_digest, engine_executes_instruction, created_at
    ) VALUES (
      ${account}, 'procedure:fold-admitted-count-card-day', ${version},
      '${text}', '${digest}', FALSE,
      TIMESTAMPTZ '2026-11-20 00:00:00+00'
    );
  `;
  await expectRejection(
    procedureInsert(202, 9, "planted instruction", "a".repeat(32)),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    procedureInsert(303, 9, "missing instruction", "a".repeat(32)),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_procedure
     SET instruction_text = 'rewritten instruction',
         instruction_digest = '${"c".repeat(32)}'
     WHERE account_id = 202 AND procedure_version = 1`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_procedure
     SET created_at = TIMESTAMPTZ '2026-11-24 00:00:00+00'
     WHERE account_id = 202 AND procedure_version = 1`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_procedure
     SET account_id = 101
     WHERE account_id = 202 AND procedure_version = 1`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_procedure
     SET procedure_version = 9,
         instruction_text = 'rewritten instruction',
         instruction_digest = '${"c".repeat(32)}'
     WHERE account_id = 202 AND procedure_version = 1`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `DELETE FROM agent_accs_procedure
     WHERE account_id = 202 AND procedure_version = 1`,
    "PROCEDURE IMMUTABLE",
  );
  await database.exec(`
    CREATE ROLE accs_procedure_scope NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_procedure_scope;
    GRANT INSERT ON agent_accs_procedure TO accs_procedure_scope;
  `);
  await database.exec("SET ROLE accs_procedure_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      procedureInsert(202, 9, "planted instruction", "a".repeat(32)),
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      procedureInsert(303, 9, "missing instruction", "a".repeat(32)),
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  await database.exec(
    procedureInsert(101, 9, "session instruction", "f".repeat(32)),
  );
  await database.exec(`
    UPDATE agent_accs_procedure
    SET instruction_text = 'session instruction edited',
        instruction_digest = '${"e".repeat(32)}',
        created_at = TIMESTAMPTZ '2026-11-24 01:00:00+00'
    WHERE account_id = 101 AND procedure_version = 9
  `);
  await expectRejection(
    `UPDATE agent_accs_procedure
     SET procedure_version = 10
     WHERE account_id = 101 AND procedure_version = 9`,
    "PROCEDURE IMMUTABLE",
  );
  await expectRejection(
    `UPDATE agent_accs_procedure
     SET account_id = 202
     WHERE account_id = 101 AND procedure_version = 9`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `DELETE FROM agent_accs_procedure
     WHERE account_id = 101 AND procedure_version = 9`,
    "PROCEDURE IMMUTABLE",
  );
  const sessionProcedure = await database.query(`
    SELECT procedure_version, instruction_text, instruction_digest,
           created_at, engine_executes_instruction
    FROM agent_accs_procedure
    WHERE account_id = 101 AND procedure_version = 9
  `);
  const neighborProcedureKept = await database.query(`
    SELECT procedure_version, instruction_text, instruction_digest,
           created_at, engine_executes_instruction
    FROM agent_accs_procedure
    WHERE account_id = 202
    ORDER BY procedure_version
  `);
  await database.exec("SELECT set_config('app.account_id', '202', false);");
  const neighborProcedureRead = await database.query(`
    SELECT procedure_version, instruction_text, instruction_digest,
           created_at, engine_executes_instruction
    FROM agent_accs_procedure
    WHERE account_id = 202
    ORDER BY procedure_version
  `);
  await database.exec("SELECT set_config('app.account_id', '101', false);");
  assert(
    neighborProcedureBefore.rows.length === 1 &&
      Number(neighborProcedureBefore.rows[0]?.procedure_version) === 1 &&
      neighborProcedureBefore.rows[0]?.instruction_text.startsWith(
        "Point-look up",
      ) &&
      neighborProcedureBefore.rows[0]?.engine_executes_instruction === false &&
      neighborProcedureKept.rows.length === 1 &&
      Number(neighborProcedureKept.rows[0]?.procedure_version) === 1 &&
      neighborProcedureKept.rows[0]?.instruction_text ===
        neighborProcedureBefore.rows[0]?.instruction_text &&
      neighborProcedureKept.rows[0]?.instruction_digest ===
        neighborProcedureBefore.rows[0]?.instruction_digest &&
      neighborProcedureKept.rows[0]?.created_at?.toISOString() ===
        neighborProcedureBefore.rows[0]?.created_at?.toISOString() &&
      neighborProcedureRead.rows.length === 1 &&
      neighborProcedureRead.rows[0]?.instruction_text ===
        neighborProcedureBefore.rows[0]?.instruction_text &&
      neighborProcedureRead.rows[0]?.instruction_digest ===
        neighborProcedureBefore.rows[0]?.instruction_digest &&
      neighborProcedureRead.rows[0]?.engine_executes_instruction === false &&
      Number(sessionProcedure.rows[0]?.procedure_version) === 9 &&
      sessionProcedure.rows[0]?.instruction_text ===
        "session instruction edited" &&
      sessionProcedure.rows[0]?.instruction_digest === "e".repeat(32) &&
      sessionProcedure.rows[0]?.created_at?.toISOString() ===
        "2026-11-24T01:00:00.000Z" &&
      sessionProcedure.rows[0]?.engine_executes_instruction === false,
    `cross-tenant procedure insert changed the neighbor instruction: ${JSON.stringify({
      before: neighborProcedureBefore.rows[0],
      kept: neighborProcedureKept.rows[0],
      read: neighborProcedureRead.rows[0],
      session: sessionProcedure.rows[0],
    })}`,
  );

  const profileProtectDef = await database.query(`
    SELECT pg_get_functiondef(oid) AS def
    FROM pg_proc
    WHERE proname = 'protect_agent_accs_profile'
  `);
  const profileProtectBody = profileProtectDef.rows[0]?.def ?? "";
  const profileScopeAt = profileProtectBody.indexOf(
    "NEW.account_id IS DISTINCT FROM",
  );
  const profileDraftAt = profileProtectBody.indexOf("PROFILE MUST START DRAFT");
  const profileOldScopeAt = profileProtectBody.indexOf(
    "OLD.account_id IS DISTINCT FROM NULLIF",
  );
  const profileDraftApprovalAt = profileProtectBody.indexOf(
    "OLD.status = 'DRAFT' AND NEW.status = 'APPROVED'",
  );
  const profileApprovalScopeAt = profileProtectBody.indexOf(
    "NEW.account_id IS DISTINCT FROM",
    profileDraftApprovalAt === -1 ? profileProtectBody.length : profileDraftApprovalAt,
  );
  const profileTransitionAt = profileProtectBody.indexOf(
    "PROFILE TRANSITION REJECTED",
  );
  const profileUpdateImmutableAt = profileProtectBody.indexOf(
    "APPROVED PROFILE IMMUTABLE",
    profileDraftApprovalAt === -1 ? profileProtectBody.length : profileDraftApprovalAt,
  );
  const profileTrigger = await database.query(`
    SELECT pg_get_triggerdef(oid) AS def
    FROM pg_trigger
    WHERE tgname = 'protect_agent_accs_profile_row'
      AND NOT tgisinternal
  `);
  const profileTriggerDef = profileTrigger.rows[0]?.def ?? "";
  assert(
    profileScopeAt !== -1 &&
      profileDraftAt !== -1 &&
      profileOldScopeAt !== -1 &&
      profileDraftApprovalAt !== -1 &&
      profileApprovalScopeAt !== -1 &&
      profileTransitionAt !== -1 &&
      profileUpdateImmutableAt !== -1 &&
      profileScopeAt < profileDraftAt &&
      profileOldScopeAt < profileDraftAt &&
      profileDraftApprovalAt < profileApprovalScopeAt &&
      profileApprovalScopeAt < profileUpdateImmutableAt &&
      profileApprovalScopeAt < profileTransitionAt &&
      !profileProtectBody.includes("FROM agent_accs_") &&
      profileTriggerDef.includes("INSERT") &&
      profileTriggerDef.includes("UPDATE") &&
      profileTriggerDef.includes("DELETE"),
    "profile trigger must reject a foreign account before the draft check and a foreign update before the transition",
  );
  const neighborProfileBefore = await database.query(`
    SELECT profile_id::text AS profile_id, profile_version, status::text AS status,
           definition_hash
    FROM agent_accs_profile
    WHERE account_id = 202
    ORDER BY profile_id
  `);
  const profileInsert = (account, id, status, hash, evidence, approvedAt) => `
    INSERT INTO agent_accs_profile (
      account_id, profile_id, profile_version, status, definition_hash,
      max_cards_per_day, budget_project_units, synopsis_steward_a,
      synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
    ) VALUES (
      ${account}, '${id}', 1, '${status}', '${hash}',
      100, 10, 'principal:accs-a', 'principal:accs-b',
      'procedure:fold-admitted-count-card-day',
      '${evidence}',
      TIMESTAMPTZ '2026-11-25 00:00:00+00', ${approvedAt}
    );
  `;
  await expectRejection(
    profileInsert(
      202,
      "10000000-0000-0000-0000-000000000125",
      "DRAFT",
      "a".repeat(32),
      "30000000-0000-0000-0000-000000000202",
      "NULL",
    ),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    profileInsert(
      202,
      "10000000-0000-0000-0000-000000000125",
      "APPROVED",
      "a".repeat(32),
      "30000000-0000-0000-0000-000000000202",
      "TIMESTAMPTZ '2026-11-25 00:00:00+00'",
    ),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    profileInsert(
      303,
      "10000000-0000-0000-0000-000000000303",
      "DRAFT",
      "a".repeat(32),
      "30000000-0000-0000-0000-000000000303",
      "NULL",
    ),
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    CREATE ROLE accs_profile_scope NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_profile_scope;
    GRANT INSERT ON agent_accs_profile TO accs_profile_scope;
  `);
  await database.exec("SET ROLE accs_profile_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      profileInsert(
        202,
        "10000000-0000-0000-0000-000000000125",
        "DRAFT",
        "a".repeat(32),
        "30000000-0000-0000-0000-000000000202",
        "NULL",
      ),
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      profileInsert(
        303,
        "10000000-0000-0000-0000-000000000303",
        "DRAFT",
        "a".repeat(32),
        "30000000-0000-0000-0000-000000000303",
        "NULL",
      ),
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  await database.exec(
    profileInsert(
      101,
      "10000000-0000-0000-0000-000000000126",
      "DRAFT",
      "d".repeat(32),
      "30000000-0000-0000-0000-000000000001",
      "NULL",
    ),
  );
  await database.exec(`
    UPDATE agent_accs_profile
    SET status = 'APPROVED',
        approved_at = TIMESTAMPTZ '2026-11-25 01:00:00+00',
        definition_hash = '${"f".repeat(32)}'
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000126'
  `);
  await expectRejection(
    profileInsert(
      101,
      "10000000-0000-0000-0000-000000000128",
      "APPROVED",
      "a".repeat(32),
      "30000000-0000-0000-0000-000000000001",
      "TIMESTAMPTZ '2026-11-25 00:00:00+00'",
    ),
    "PROFILE MUST START DRAFT",
  );
  await database.exec(
    profileInsert(
      101,
      "10000000-0000-0000-0000-000000000127",
      "DRAFT",
      "c".repeat(32),
      "30000000-0000-0000-0000-000000000001",
      "NULL",
    ),
  );
  await database.exec(`
    DELETE FROM agent_accs_profile
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000127'
  `);
  const sessionProfile = await database.query(`
    SELECT status::text AS status, definition_hash, approved_at
    FROM agent_accs_profile
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000126'
  `);
  const plantedProfile = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_profile
    WHERE profile_id = '10000000-0000-0000-0000-000000000125'
  `);
  const deletedDraft = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_profile
    WHERE profile_id = '10000000-0000-0000-0000-000000000127'
  `);
  const neighborProfileKept = await database.query(`
    SELECT profile_id::text AS profile_id, profile_version, status::text AS status,
           definition_hash
    FROM agent_accs_profile
    WHERE account_id = 202
    ORDER BY profile_id
  `);
  await database.exec("SELECT set_config('app.account_id', '202', false);");
  const neighborProfileRead = await database.query(`
    SELECT profile_id::text AS profile_id, profile_version, status::text AS status,
           definition_hash
    FROM agent_accs_profile
    WHERE account_id = 202
    ORDER BY profile_id
  `);
  await database.exec("SELECT set_config('app.account_id', '101', false);");
  assert(
    neighborProfileBefore.rows.length === 1 &&
      neighborProfileBefore.rows[0]?.profile_id ===
        "10000000-0000-0000-0000-000000000202" &&
      Number(neighborProfileBefore.rows[0]?.profile_version) === 1 &&
      neighborProfileBefore.rows[0]?.status === "APPROVED" &&
      neighborProfileBefore.rows[0]?.definition_hash === "e".repeat(32) &&
      neighborProfileKept.rows.length === 1 &&
      neighborProfileKept.rows[0]?.profile_id ===
        neighborProfileBefore.rows[0]?.profile_id &&
      neighborProfileKept.rows[0]?.status === "APPROVED" &&
      neighborProfileKept.rows[0]?.definition_hash === "e".repeat(32) &&
      neighborProfileRead.rows.length === 1 &&
      neighborProfileRead.rows[0]?.profile_id ===
        neighborProfileBefore.rows[0]?.profile_id &&
      neighborProfileRead.rows[0]?.status === "APPROVED" &&
      neighborProfileRead.rows[0]?.definition_hash === "e".repeat(32) &&
      Number(plantedProfile.rows[0]?.n) === 0 &&
      Number(deletedDraft.rows[0]?.n) === 0 &&
      sessionProfile.rows[0]?.status === "APPROVED" &&
      sessionProfile.rows[0]?.definition_hash === "f".repeat(32) &&
      sessionProfile.rows[0]?.approved_at?.toISOString() ===
        "2026-11-25T01:00:00.000Z",
    `cross-tenant profile insert changed the neighbor profile: ${JSON.stringify({
      before: neighborProfileBefore.rows[0],
      kept: neighborProfileKept.rows[0],
      read: neighborProfileRead.rows[0],
      planted: plantedProfile.rows[0],
      deleted: deletedDraft.rows[0],
      session: sessionProfile.rows[0],
    })}`,
  );

  await database.exec("SELECT set_config('app.account_id', '202', false);");
  await database.exec(
    profileInsert(
      202,
      "10000000-0000-0000-0000-000000000226",
      "DRAFT",
      "d".repeat(32),
      "30000000-0000-0000-0000-000000000202",
      "NULL",
    ),
  );
  await database.exec("SELECT set_config('app.account_id', '101', false);");
  const neighborApprovedBefore = await database.query(`
    SELECT status::text AS status, definition_hash, approved_at, created_at
    FROM agent_accs_profile
    WHERE account_id = 202
      AND profile_id = '10000000-0000-0000-0000-000000000202'
  `);
  const neighborDraftBefore = await database.query(`
    SELECT status::text AS status, definition_hash, approved_at, created_at
    FROM agent_accs_profile
    WHERE account_id = 202
      AND profile_id = '10000000-0000-0000-0000-000000000226'
  `);
  await expectRejection(
    `UPDATE agent_accs_profile
     SET status = 'APPROVED',
         approved_at = TIMESTAMPTZ '2026-11-26 01:00:00+00',
         definition_hash = '${"f".repeat(32)}'
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000226'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_profile
     SET definition_hash = '${"a".repeat(32)}'
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000226'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_profile
     SET approved_at = TIMESTAMPTZ '2026-11-26 02:00:00+00'
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_profile
     SET created_at = TIMESTAMPTZ '2026-11-26 02:00:00+00'
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_profile
     SET status = 'REVOKED'
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_profile
     SET account_id = 101
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_profile
     SET definition_hash = '${"f".repeat(32)}'
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000202'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `DELETE FROM agent_accs_profile
     WHERE account_id = 202
       AND profile_id = '10000000-0000-0000-0000-000000000202'`,
    "APPROVED PROFILE IMMUTABLE",
  );
  await database.exec(
    profileInsert(
      101,
      "10000000-0000-0000-0000-000000000129",
      "DRAFT",
      "b".repeat(32),
      "30000000-0000-0000-0000-000000000001",
      "NULL",
    ),
  );
  await expectRejection(
    `UPDATE agent_accs_profile
     SET account_id = 202,
         status = 'APPROVED',
         approved_at = TIMESTAMPTZ '2026-11-26 04:00:00+00',
         definition_hash = '${"f".repeat(32)}',
         evidence_id = '30000000-0000-0000-0000-000000000202'
     WHERE account_id = 101
       AND profile_id = '10000000-0000-0000-0000-000000000129'`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    UPDATE agent_accs_profile
    SET approved_at = TIMESTAMPTZ '2026-11-26 03:00:00+00',
        created_at = TIMESTAMPTZ '2026-11-26 03:00:00+00'
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000126'
  `);
  await expectRejection(
    `UPDATE agent_accs_profile
     SET account_id = 202
     WHERE account_id = 101
       AND profile_id = '10000000-0000-0000-0000-000000000126'`,
    "APPROVED PROFILE IMMUTABLE",
  );
  await database.exec(`
    UPDATE agent_accs_profile
    SET status = 'REVOKED'
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000126'
  `);
  const sessionProfileAfter = await database.query(`
    SELECT status::text AS status, definition_hash, approved_at, created_at
    FROM agent_accs_profile
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000126'
  `);
  const sessionDraftKept = await database.query(`
    SELECT status::text AS status, definition_hash, account_id::text AS account_id
    FROM agent_accs_profile
    WHERE profile_id = '10000000-0000-0000-0000-000000000129'
  `);
  const neighborApprovedKept = await database.query(`
    SELECT status::text AS status, definition_hash, approved_at, created_at
    FROM agent_accs_profile
    WHERE account_id = 202
      AND profile_id = '10000000-0000-0000-0000-000000000202'
  `);
  const neighborDraftKept = await database.query(`
    SELECT status::text AS status, definition_hash, approved_at, created_at
    FROM agent_accs_profile
    WHERE account_id = 202
      AND profile_id = '10000000-0000-0000-0000-000000000226'
  `);
  await database.exec("SELECT set_config('app.account_id', '202', false);");
  const neighborApprovedRead = await database.query(`
    SELECT status::text AS status, definition_hash, approved_at, created_at
    FROM agent_accs_profile
    WHERE account_id = 202
      AND profile_id = '10000000-0000-0000-0000-000000000202'
  `);
  const neighborDraftRead = await database.query(`
    SELECT status::text AS status, definition_hash, approved_at, created_at
    FROM agent_accs_profile
    WHERE account_id = 202
      AND profile_id = '10000000-0000-0000-0000-000000000226'
  `);
  await database.exec("SELECT set_config('app.account_id', '101', false);");
  assert(
    neighborApprovedBefore.rows.length === 1 &&
      neighborApprovedBefore.rows[0]?.status === "APPROVED" &&
      neighborApprovedBefore.rows[0]?.definition_hash === "e".repeat(32) &&
      neighborDraftBefore.rows.length === 1 &&
      neighborDraftBefore.rows[0]?.status === "DRAFT" &&
      neighborDraftBefore.rows[0]?.definition_hash === "d".repeat(32) &&
      neighborDraftBefore.rows[0]?.approved_at === null &&
      neighborApprovedKept.rows[0]?.status === "APPROVED" &&
      neighborApprovedKept.rows[0]?.definition_hash === "e".repeat(32) &&
      neighborApprovedKept.rows[0]?.approved_at?.toISOString() ===
        neighborApprovedBefore.rows[0]?.approved_at?.toISOString() &&
      neighborApprovedKept.rows[0]?.created_at?.toISOString() ===
        neighborApprovedBefore.rows[0]?.created_at?.toISOString() &&
      neighborDraftKept.rows[0]?.status === "DRAFT" &&
      neighborDraftKept.rows[0]?.definition_hash === "d".repeat(32) &&
      neighborDraftKept.rows[0]?.approved_at === null &&
      neighborApprovedRead.rows[0]?.status === "APPROVED" &&
      neighborApprovedRead.rows[0]?.definition_hash === "e".repeat(32) &&
      neighborDraftRead.rows[0]?.status === "DRAFT" &&
      neighborDraftRead.rows[0]?.definition_hash === "d".repeat(32) &&
      sessionProfileAfter.rows[0]?.status === "REVOKED" &&
      sessionProfileAfter.rows[0]?.definition_hash === "f".repeat(32) &&
      sessionProfileAfter.rows[0]?.approved_at?.toISOString() ===
        "2026-11-26T03:00:00.000Z" &&
      sessionProfileAfter.rows[0]?.created_at?.toISOString() ===
        "2026-11-26T03:00:00.000Z" &&
      sessionDraftKept.rows.length === 1 &&
      sessionDraftKept.rows[0]?.status === "DRAFT" &&
      sessionDraftKept.rows[0]?.definition_hash === "b".repeat(32) &&
      sessionDraftKept.rows[0]?.account_id === "101",
    `cross-tenant profile update changed the neighbor profile: ${JSON.stringify({
      approvedBefore: neighborApprovedBefore.rows[0],
      approvedKept: neighborApprovedKept.rows[0],
      approvedRead: neighborApprovedRead.rows[0],
      draftBefore: neighborDraftBefore.rows[0],
      draftKept: neighborDraftKept.rows[0],
      draftRead: neighborDraftRead.rows[0],
      session: sessionProfileAfter.rows[0],
      sessionDraft: sessionDraftKept.rows[0],
    })}`,
  );

  const sessionProtectDef = await database.query(`
    SELECT pg_get_functiondef(oid) AS def
    FROM pg_proc
    WHERE proname = 'protect_agent_accs_session'
  `);
  const sessionProtectBody = sessionProtectDef.rows[0]?.def ?? "";
  const sessionInsertScopeAt = sessionProtectBody.indexOf(
    "NEW.account_id IS DISTINCT FROM",
  );
  const sessionUpdateAt = sessionProtectBody.indexOf("TG_OP = 'UPDATE'");
  const sessionOldScopeAt = sessionProtectBody.indexOf(
    "OLD.account_id IS DISTINCT FROM",
  );
  const sessionDeleteAt = sessionProtectBody.indexOf("TG_OP = 'DELETE'");
  const sessionTruncateAt = sessionProtectBody.indexOf("TG_OP = 'TRUNCATE'");
  const sessionTrigger = await database.query(`
    SELECT pg_get_triggerdef(oid) AS def
    FROM pg_trigger
    WHERE tgname = 'protect_agent_accs_session_row'
      AND NOT tgisinternal
  `);
  const sessionTriggerDef = sessionTrigger.rows[0]?.def ?? "";
  const sessionStatement = await database.query(`
    SELECT pg_get_triggerdef(oid) AS def
    FROM pg_trigger
    WHERE tgname = 'protect_agent_accs_session_statement'
      AND NOT tgisinternal
  `);
  const sessionStatementDef = sessionStatement.rows[0]?.def ?? "";
  assert(
    sessionInsertScopeAt !== -1 &&
      sessionUpdateAt !== -1 &&
      sessionOldScopeAt !== -1 &&
      sessionDeleteAt !== -1 &&
      sessionTruncateAt !== -1 &&
      sessionTruncateAt < sessionInsertScopeAt &&
      sessionInsertScopeAt < sessionUpdateAt &&
      sessionUpdateAt < sessionOldScopeAt &&
      sessionOldScopeAt < sessionDeleteAt &&
      !sessionProtectBody.includes("FROM agent_accs_") &&
      !sessionProtectBody.includes("opened_by") &&
      sessionTriggerDef.includes("INSERT") &&
      sessionTriggerDef.includes("UPDATE") &&
      sessionTriggerDef.includes("DELETE") &&
      sessionStatementDef.includes("TRUNCATE") &&
      sessionStatementDef.includes("EACH STATEMENT"),
    "session trigger must reject a foreign account before the profile foreign key",
  );
  const neighborSessionBefore = await database.query(`
    SELECT status::text AS status, budget_project_units, consumed_project_units,
           opened_by, created_at, profile_id::text AS profile_id
    FROM agent_accs_session
    WHERE account_id = 202
      AND session_id = '20000000-0000-0000-0000-000000000220'
  `);
  const sessionInsert = (account, id, profile, openedBy) => `
    INSERT INTO agent_accs_session (
      account_id, session_id, profile_id, profile_version, status,
      budget_project_units, consumed_project_units, max_cards_per_day,
      opened_by, created_at
    ) VALUES (
      ${account}, '${id}', '${profile}', 1, 'OPEN',
      9, 0, 100, '${openedBy}', TIMESTAMPTZ '2026-11-27 00:00:00+00'
    );
  `;
  await expectRejection(
    `UPDATE agent_accs_session
     SET budget_project_units = 1
     WHERE account_id = 202
       AND session_id = '20000000-0000-0000-0000-000000000220'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_session
     SET status = 'SEALED'
     WHERE account_id = 202
       AND session_id = '20000000-0000-0000-0000-000000000220'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_session
     SET created_at = TIMESTAMPTZ '2026-11-27 02:00:00+00'
     WHERE account_id = 202
       AND session_id = '20000000-0000-0000-0000-000000000220'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_session
     SET opened_by = 'principal:planted'
     WHERE account_id = 202
       AND session_id = '20000000-0000-0000-0000-000000000220'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_session
     SET account_id = 101
     WHERE account_id = 202
       AND session_id = '20000000-0000-0000-0000-000000000220'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `UPDATE agent_accs_session
     SET session_id = '20000000-0000-0000-0000-000000000221'
     WHERE account_id = 202
       AND session_id = '20000000-0000-0000-0000-000000000220'`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    sessionInsert(
      202,
      "20000000-0000-0000-0000-000000000226",
      "10000000-0000-0000-0000-000000000202",
      "principal:planted",
    ),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    sessionInsert(
      303,
      "20000000-0000-0000-0000-000000000303",
      "10000000-0000-0000-0000-000000000303",
      "principal:planted",
    ),
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `DELETE FROM agent_accs_session
     WHERE account_id = 202
       AND session_id = '20000000-0000-0000-0000-000000000220'`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    CREATE ROLE accs_session_scope NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_session_scope;
    GRANT INSERT, UPDATE, DELETE ON agent_accs_session TO accs_session_scope;
  `);
  await database.exec("SET ROLE accs_session_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      sessionInsert(
        202,
        "20000000-0000-0000-0000-000000000226",
        "10000000-0000-0000-0000-000000000202",
        "principal:planted",
      ),
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      sessionInsert(
        303,
        "20000000-0000-0000-0000-000000000303",
        "10000000-0000-0000-0000-000000000303",
        "principal:planted",
      ),
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  await database.exec(
    sessionInsert(
      101,
      "20000000-0000-0000-0000-000000000127",
      "10000000-0000-0000-0000-000000000001",
      "principal:operator",
    ),
  );
  await database.exec(`
    UPDATE agent_accs_session
    SET budget_project_units = 12
    WHERE account_id = 101
      AND session_id = '20000000-0000-0000-0000-000000000127'
  `);
  await database.exec(`
    UPDATE agent_accs_session
    SET budget_project_units = 10
    WHERE account_id = 101
      AND session_id = '20000000-0000-0000-0000-000000000127'
  `);
  await database.exec(`
    UPDATE agent_accs_session
    SET status = 'SEALED'
    WHERE account_id = 101
      AND session_id = '20000000-0000-0000-0000-000000000127'
  `);
  await database.exec(`
    UPDATE agent_accs_session
    SET status = 'OPEN'
    WHERE account_id = 101
      AND session_id = '20000000-0000-0000-0000-000000000127'
  `);
  await database.exec(`
    UPDATE agent_accs_session
    SET created_at = TIMESTAMPTZ '2026-11-27 03:00:00+00',
        opened_by = 'principal:operator-reset'
    WHERE account_id = 101
      AND session_id = '20000000-0000-0000-0000-000000000127'
  `);
  await database.exec(`
    UPDATE agent_accs_session
    SET session_id = '20000000-0000-0000-0000-000000000128'
    WHERE account_id = 101
      AND session_id = '20000000-0000-0000-0000-000000000127'
  `);
  await expectRejection(
    `UPDATE agent_accs_session
     SET account_id = 202
     WHERE account_id = 101
       AND session_id = '20000000-0000-0000-0000-000000000128'`,
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    DELETE FROM agent_accs_session
    WHERE account_id = 101
      AND session_id = '20000000-0000-0000-0000-000000000128'
  `);
  await database.exec(`
    SELECT open_agent_accs_session(
      101, '20000000-0000-0000-0000-000000000129',
      '10000000-0000-0000-0000-000000000001', 1, 'principal:operator'
    );
  `);
  await database.exec(`
    DELETE FROM agent_accs_session
    WHERE account_id = 101
      AND session_id = '20000000-0000-0000-0000-000000000129'
  `);
  const sessionRow = await database.query(`
    SELECT status::text AS status, budget_project_units, opened_by, created_at,
           account_id::text AS account_id
    FROM agent_accs_session
    WHERE session_id = '20000000-0000-0000-0000-000000000128'
       OR session_id = '20000000-0000-0000-0000-000000000127'
       OR session_id = '20000000-0000-0000-0000-000000000129'
  `);
  const plantedSession = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_session
    WHERE session_id = '20000000-0000-0000-0000-000000000226'
       OR session_id = '20000000-0000-0000-0000-000000000303'
  `);
  const neighborSessionKept = await database.query(`
    SELECT status::text AS status, budget_project_units, consumed_project_units,
           opened_by, created_at, profile_id::text AS profile_id
    FROM agent_accs_session
    WHERE account_id = 202
      AND session_id = '20000000-0000-0000-0000-000000000220'
  `);
  await database.exec("SELECT set_config('app.account_id', '202', false);");
  const neighborSessionRead = await database.query(`
    SELECT status::text AS status, budget_project_units, consumed_project_units,
           opened_by, created_at, profile_id::text AS profile_id
    FROM agent_accs_session
    WHERE account_id = 202
      AND session_id = '20000000-0000-0000-0000-000000000220'
  `);
  await database.exec("SELECT set_config('app.account_id', '101', false);");
  assert(
    neighborSessionBefore.rows.length === 1 &&
      neighborSessionBefore.rows[0]?.status === "OPEN" &&
      Number(neighborSessionBefore.rows[0]?.budget_project_units) === 10 &&
      Number(neighborSessionBefore.rows[0]?.consumed_project_units) === 1 &&
      neighborSessionBefore.rows[0]?.opened_by === "principal:operator-202" &&
      neighborSessionKept.rows.length === 1 &&
      neighborSessionKept.rows[0]?.status === "OPEN" &&
      Number(neighborSessionKept.rows[0]?.budget_project_units) === 10 &&
      Number(neighborSessionKept.rows[0]?.consumed_project_units) === 1 &&
      neighborSessionKept.rows[0]?.opened_by === "principal:operator-202" &&
      neighborSessionKept.rows[0]?.created_at?.toISOString() ===
        neighborSessionBefore.rows[0]?.created_at?.toISOString() &&
      neighborSessionKept.rows[0]?.profile_id ===
        neighborSessionBefore.rows[0]?.profile_id &&
      neighborSessionRead.rows.length === 1 &&
      neighborSessionRead.rows[0]?.status === "OPEN" &&
      Number(neighborSessionRead.rows[0]?.budget_project_units) === 10 &&
      Number(neighborSessionRead.rows[0]?.consumed_project_units) === 1 &&
      neighborSessionRead.rows[0]?.opened_by === "principal:operator-202" &&
      Number(plantedSession.rows[0]?.n) === 0 &&
      sessionRow.rows.length === 0,
    `cross-tenant session write changed the neighbor session: ${JSON.stringify({
      before: neighborSessionBefore.rows[0],
      kept: neighborSessionKept.rows[0],
      read: neighborSessionRead.rows[0],
      planted: plantedSession.rows[0],
      session: sessionRow.rows,
    })}`,
  );

  const sessionsBeforeTruncate = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_session",
  );
  await expectRejection(
    "TRUNCATE agent_accs_session",
    "TENANT SCOPE REJECTED",
  );
  await database.exec(`
    GRANT TRUNCATE ON agent_accs_session TO accs_session_scope;
  `);
  await database.exec("SET ROLE accs_session_scope");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      "TRUNCATE agent_accs_session",
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  await database.exec(
    sessionInsert(
      101,
      "20000000-0000-0000-0000-000000000130",
      "10000000-0000-0000-0000-000000000001",
      "principal:operator",
    ),
  );
  await database.exec(`
    DELETE FROM agent_accs_session
    WHERE account_id = 101
      AND session_id = '20000000-0000-0000-0000-000000000130'
  `);
  const sessionsAfterTruncate = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_session",
  );
  const truncatedNeighbor = await database.query(`
    SELECT status::text AS status, budget_project_units, consumed_project_units,
           opened_by
    FROM agent_accs_session
    WHERE account_id = 202
      AND session_id = '20000000-0000-0000-0000-000000000220'
  `);
  const sameTenantAfterTruncate = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_session
    WHERE session_id = '20000000-0000-0000-0000-000000000130'
  `);
  assert(
    Number(sessionsBeforeTruncate.rows[0]?.n) > 0 &&
      Number(sessionsAfterTruncate.rows[0]?.n) ===
        Number(sessionsBeforeTruncate.rows[0]?.n) &&
      truncatedNeighbor.rows.length === 1 &&
      truncatedNeighbor.rows[0]?.status === "OPEN" &&
      Number(truncatedNeighbor.rows[0]?.budget_project_units) === 10 &&
      Number(truncatedNeighbor.rows[0]?.consumed_project_units) === 1 &&
      truncatedNeighbor.rows[0]?.opened_by === "principal:operator-202" &&
      Number(sameTenantAfterTruncate.rows[0]?.n) === 0,
    `session truncate removed a neighbor budget: ${JSON.stringify({
      before: sessionsBeforeTruncate.rows[0],
      after: sessionsAfterTruncate.rows[0],
      neighbor: truncatedNeighbor.rows[0],
      sameTenant: sameTenantAfterTruncate.rows[0],
    })}`,
  );

  await expectRejection(
    "SELECT accs_lock_tenant_day(202, DATE '2026-12-01')",
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    "SELECT accs_lock_tenant_day(303, DATE '2026-11-29')",
    "TENANT SCOPE REJECTED",
  );
  await database.exec("SELECT accs_lock_tenant_day(101, DATE '2026-10-26')");
  await database.exec(`
    CREATE ROLE accs_day_lock NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_day_lock;
  `);
  await database.exec("SET ROLE accs_day_lock");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await expectRejection(
      "SELECT accs_lock_tenant_day(202, DATE '2026-12-01')",
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      "SELECT accs_lock_tenant_day(303, DATE '2026-11-29')",
      "TENANT SCOPE REJECTED",
    );
    const directLocks = [
      "pg_advisory_xact_lock(hashtext('accs-day'), hashtext('202|2026-12-01'))",
      "pg_advisory_lock(hashtext('accs-day'), hashtext('202|2026-12-01'))",
      "pg_advisory_xact_lock_shared(hashtext('accs-day'), hashtext('202|2026-12-01'))",
      "pg_advisory_lock_shared(hashtext('accs-day'), hashtext('202|2026-12-01'))",
      "pg_try_advisory_xact_lock(hashtext('accs-day'), hashtext('202|2026-12-01'))",
      "pg_try_advisory_lock(hashtext('accs-day'), hashtext('202|2026-12-01'))",
      "pg_try_advisory_xact_lock_shared(hashtext('accs-day'), hashtext('202|2026-12-01'))",
      "pg_try_advisory_lock_shared(hashtext('accs-day'), hashtext('202|2026-12-01'))",
      "pg_advisory_xact_lock(202::bigint)",
      "pg_advisory_lock(202::bigint)",
      "pg_advisory_xact_lock_shared(202::bigint)",
      "pg_advisory_lock_shared(202::bigint)",
      "pg_try_advisory_xact_lock(202::bigint)",
      "pg_try_advisory_lock(202::bigint)",
      "pg_try_advisory_xact_lock_shared(202::bigint)",
      "pg_try_advisory_lock_shared(202::bigint)",
    ];
    for (const call of directLocks) {
      await expectRejection(`SELECT ${call}`, "permission denied");
    }
    await database.exec("SELECT accs_lock_tenant_day(101, DATE '2026-12-03')");
    await database.exec("SELECT accs_lock_audit_chain(101)");
    await expectRejection(
      "SELECT accs_lock_audit_chain(202)",
      "TENANT SCOPE REJECTED",
    );
    await expectRejection(
      "SELECT accs_lock_audit_chain(303)",
      "TENANT SCOPE REJECTED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }
  const neighborDayAfterLock = await database.query(`
    SELECT status::text AS status, budget_project_units, consumed_project_units,
           opened_by
    FROM agent_accs_session
    WHERE account_id = 202
      AND session_id = '20000000-0000-0000-0000-000000000220'
  `);
  assert(
    neighborDayAfterLock.rows.length === 1 &&
      neighborDayAfterLock.rows[0]?.status === "OPEN" &&
      Number(neighborDayAfterLock.rows[0]?.budget_project_units) === 10 &&
      Number(neighborDayAfterLock.rows[0]?.consumed_project_units) === 1 &&
      neighborDayAfterLock.rows[0]?.opened_by === "principal:operator-202",
    `cross-tenant day lock changed the neighbor session: ${JSON.stringify(neighborDayAfterLock.rows[0])}`,
  );

  await database.exec(`
    CREATE ROLE accs_reader NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_reader;
    GRANT SELECT ON agent_accs_synopsis TO accs_reader;
  `);
  await database.exec("SET ROLE accs_reader");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    const visible = await database.query(
      "SELECT count(*)::int AS n FROM agent_accs_synopsis",
    );
    await database.exec("SELECT set_config('app.account_id', '999', false);");
    const hidden = await database.query(
      "SELECT count(*)::int AS n FROM agent_accs_synopsis",
    );
    assert(
      Number(visible.rows[0]?.n) >= 1 && Number(hidden.rows[0]?.n) === 0,
      `tenant read isolation failed: visible ${visible.rows[0]?.n}, hidden ${hidden.rows[0]?.n}`,
    );
    await expectRejection(
      "SELECT count(*) FROM agent_accs_day_column",
      "permission denied",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
  }

  await database.exec(`
    CREATE ROLE accs_shadow_writer NOLOGIN;
    GRANT USAGE ON SCHEMA public TO accs_shadow_writer;
    GRANT INSERT ON agent_accs_sealed_card TO accs_shadow_writer;
  `);
  await database.exec("SET ROLE accs_shadow_writer");
  try {
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await database.exec(`
      CREATE TEMP TABLE agent_accs_synopsis (
        account_id BIGINT,
        utc_day DATE,
        completeness TEXT
      );
    `);
    await expectRejection(
      `INSERT INTO public.agent_accs_sealed_card (
         account_id, utc_day, consumer_principal_id, ack_hold_card_id,
         reader_principal_id, source_plane, hold_card_class, hold_card_reason,
         hold_card_recorded, trusted_next_action, ack_hold_class, ack_hold_reason,
         ack_hold_recorded, effect_observation, attested_key_kind, body_visibility,
         access_path, inlines_fact_body, executes_tool, opens_nested_expiry,
         packet_scan_used, ack_promoted_to_trust, sealed_at, created_at
       ) VALUES (
         101, DATE '2026-10-26', 'principal:consumer-shadow',
         '40000000-0000-0000-0000-000000000199',
         'principal:reader-1', 'ack-hold-card', 'HOLD_PERCEIVED',
         'ACK_HELD_HOLD_PERCEIVED', TRUE, 'PERCEIVE_ACK_HELD_HOLD', 'ACK_HELD',
         'ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD', TRUE, 'ACKED',
         'AWAITING_CONFIRMATION', 'OMITTED', 'POINT_LOOKUP',
         FALSE, FALSE, FALSE, FALSE, FALSE,
         TIMESTAMPTZ '2026-10-26 00:00:00+00', TIMESTAMPTZ '2026-10-26 00:00:00+00'
       )`,
      "SYNOPSIS ALREADY SEALED",
    );
  } finally {
    await database.exec("RESET ROLE");
    await database.exec("SELECT set_config('app.account_id', '101', false);");
    await database.exec("DROP TABLE IF EXISTS pg_temp.agent_accs_synopsis");
  }
  const shadowCard = await database.query(`
    SELECT count(*)::int AS n
    FROM public.agent_accs_sealed_card
    WHERE ack_hold_card_id = '40000000-0000-0000-0000-000000000199'
  `);
  assert(
    Number(shadowCard.rows[0]?.n) === 0,
    `temporary synopsis hid a COMPLETE day: ${shadowCard.rows[0]?.n}`,
  );

  await database.exec(`
    CREATE TEMP TABLE agent_accs_profile (LIKE public.agent_accs_profile INCLUDING ALL);
    CREATE TEMP TABLE agent_accs_day_counter (LIKE public.agent_accs_day_counter INCLUDING ALL);
    CREATE TEMP TABLE agent_accs_day_column (LIKE public.agent_accs_day_column INCLUDING ALL);
    INSERT INTO pg_temp.agent_accs_profile
    SELECT * FROM public.agent_accs_profile
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000001'
      AND profile_version = 1;
    INSERT INTO pg_temp.agent_accs_day_counter (
      account_id, utc_day, sealed_card_count, projected_count, created_at, updated_at
    ) VALUES (
      101, DATE '2026-12-04', 1, 1, TIMESTAMPTZ '2026-12-04 00:00:00+00',
      TIMESTAMPTZ '2026-12-04 00:00:00+00'
    );
    INSERT INTO pg_temp.agent_accs_day_column (
      account_id, utc_day, bucket, tally, updated_at
    ) VALUES (
      101, DATE '2026-12-04', 'ADMITTED', 1, TIMESTAMPTZ '2026-12-04 00:00:00+00'
    );
  `);
  const forgedDigest = await database.query(`
    SELECT accs_synopsis_digest(
      101, DATE '2026-12-04', '10000000-0000-0000-0000-000000000001', 1,
      'COMPLETE', 1, 0, 0, 1
    ) AS digest
  `);
  await expectRejection(
    `SELECT set_config('accs.publishing', 'on', true);
     INSERT INTO public.agent_accs_synopsis (
       account_id, utc_day, synopsis_id, profile_id, profile_version,
       admitted_tally, refused_tally, omitted_tally, sealed_card_count,
       projected_count, max_cards_per_day, completeness, synopsis_class,
       synopsis_reason, trusted_next_action, body_visibility, access_path,
       metadata_trust, inlines_fact_body, executes_tool, opens_nested_expiry,
       packet_scan_used, second_reader_granted, synopsis_steward_a,
       synopsis_steward_b, digest, published_at
     ) VALUES (
       101, DATE '2026-12-04', '50000000-0000-0000-0000-000000000204',
       '10000000-0000-0000-0000-000000000001', 1,
       1, 0, 0, 1, 1, 100, 'COMPLETE', 'PUBLISHED', 'SEALED_CARDS_TALLIED',
       'READ_CARD_DAY_SYNOPSIS', 'OMITTED', 'COLUMN_PRUNE', 'UNTRUSTED_METADATA',
       FALSE, FALSE, FALSE, FALSE, FALSE, 'principal:accs-a', 'principal:accs-b',
       '${forgedDigest.rows[0]?.digest}', TIMESTAMPTZ '2026-12-04 00:00:00+00'
     );`,
    "SYNOPSIS DRIFT REJECTED",
  );
  const forgedSynopsis = await database.query(`
    SELECT count(*)::int AS n
    FROM public.agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-12-04'
  `);
  assert(
    Number(forgedSynopsis.rows[0]?.n) === 0,
    `temporary counter published a stored synopsis: ${forgedSynopsis.rows[0]?.n}`,
  );

  await database.exec(`
    UPDATE pg_temp.agent_accs_profile
    SET definition_hash = '${"e".repeat(32)}'
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000001'
      AND profile_version = 1;
    INSERT INTO public.agent_accs_profile_embedding (
      account_id, profile_id, profile_version, embedding_model, embedding_dims,
      embedding, definition_hash, source_watermark, updated_at
    ) VALUES (
      101, '10000000-0000-0000-0000-000000000001', 1,
      'reference-synopsis-tags-v1', 4, '[0.25,0.25,0.25,0.25]',
      '${"a".repeat(32)}', 'ack-hold-card-seal', TIMESTAMPTZ '2026-12-04 00:00:00+00'
    );
  `);
  await expectRejection(
    `UPDATE public.agent_accs_profile_embedding
     SET definition_hash = '${"e".repeat(32)}',
         embedding = '[0.1,0.1,0.1,0.7]'
     WHERE account_id = 101
       AND profile_id = '10000000-0000-0000-0000-000000000001'
       AND profile_version = 1`,
    "DEFINITION HASH REJECTED",
  );
  const shadowEmbedding = await database.query(`
    SELECT definition_hash
    FROM public.agent_accs_profile_embedding
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000001'
      AND profile_version = 1
  `);
  assert(
    shadowEmbedding.rows[0]?.definition_hash === "a".repeat(32),
    `temporary profile rewrote the stored embedding hash: ${shadowEmbedding.rows[0]?.definition_hash}`,
  );

  const realTip = await database.query(`
    SELECT seq, digest
    FROM public.agent_accs_audit_event
    WHERE account_id = 101
    ORDER BY seq DESC
    LIMIT 1
  `);
  await database.exec(`
    CREATE TEMP TABLE agent_accs_audit_event (
      LIKE public.agent_accs_audit_event INCLUDING ALL
    );
    INSERT INTO pg_temp.agent_accs_audit_event (
      account_id, seq, utc_day, event_kind, entity_key, prev_digest, digest, created_at
    ) VALUES (
      101, 998, DATE '2026-12-04', 'CARD_PROJECTED', 'temp-tip', NULL,
      repeat('a', 32), TIMESTAMPTZ '2026-12-04 00:00:00+00'
    );
  `);
  const forgedLink = await database.query(`
    SELECT accs_audit_digest(repeat('a', 32), 'CARD_PROJECTED', 'forged-link', 999) AS digest
  `);
  await expectRejection(
    `SELECT set_config('accs.auditing', 'on', true);
     INSERT INTO public.agent_accs_audit_event (
       account_id, seq, utc_day, event_kind, entity_key, prev_digest, digest, created_at
     ) VALUES (
       101, 999, DATE '2026-12-04', 'CARD_PROJECTED', 'forged-link',
       repeat('a', 32), '${forgedLink.rows[0]?.digest}',
       TIMESTAMPTZ '2026-12-04 00:00:00+00'
     );`,
    "AUDIT CHAIN REJECTED",
  );
  const tipAfterShadow = await database.query(`
    SELECT seq, digest
    FROM public.agent_accs_audit_event
    WHERE account_id = 101
    ORDER BY seq DESC
    LIMIT 1
  `);
  assert(
    Number(tipAfterShadow.rows[0]?.seq) === Number(realTip.rows[0]?.seq) &&
      tipAfterShadow.rows[0]?.digest === realTip.rows[0]?.digest,
    `temporary audit tip extended the stored chain: ${JSON.stringify(tipAfterShadow.rows[0])}`,
  );

  await database.exec(`
    DROP TABLE IF EXISTS pg_temp.agent_accs_profile;
    DROP TABLE IF EXISTS pg_temp.agent_accs_day_counter;
    DROP TABLE IF EXISTS pg_temp.agent_accs_day_column;
    DROP TABLE IF EXISTS pg_temp.agent_accs_audit_event;
  `);
  await database.exec(
    cardInsert({
      day: "2026-12-06",
      consumer: "principal:consumer-open-day",
      cardId: "40000000-0000-0000-0000-000000000206",
    }),
  );
  const openDay = await database.query(`
    SELECT sealed_card_count
    FROM public.agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-12-06'
  `);
  const neighborAfterShadow = await database.query(`
    SELECT status::text AS status, budget_project_units, consumed_project_units,
           opened_by
    FROM agent_accs_session
    WHERE account_id = 202
      AND session_id = '20000000-0000-0000-0000-000000000220'
  `);
  assert(
    Number(openDay.rows[0]?.sealed_card_count) === 1 &&
      neighborAfterShadow.rows.length === 1 &&
      neighborAfterShadow.rows[0]?.status === "OPEN" &&
      Number(neighborAfterShadow.rows[0]?.budget_project_units) === 10 &&
      Number(neighborAfterShadow.rows[0]?.consumed_project_units) === 1 &&
      neighborAfterShadow.rows[0]?.opened_by === "principal:operator-202",
    `stored-day reads changed an open day or the neighbor session: ${JSON.stringify({
      openDay: openDay.rows[0],
      neighbor: neighborAfterShadow.rows[0],
    })}`,
  );

  const storedRollupDay = await database.query(`
    SELECT admitted_tally::int AS admitted, refused_tally::int AS refused,
           omitted_tally::int AS omitted, max_cards_per_day::int AS max_cards
    FROM public.agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-26'
  `);
  await database.exec(`
    CREATE TEMP TABLE agent_accs_synopsis (
      account_id BIGINT,
      utc_day DATE,
      synopsis_id UUID,
      profile_id UUID,
      profile_version INTEGER,
      max_cards_per_day INTEGER,
      refused_tally BIGINT,
      omitted_tally BIGINT,
      sealed_card_count BIGINT,
      projected_count BIGINT,
      admitted_tally BIGINT,
      completeness TEXT,
      synopsis_class TEXT,
      synopsis_reason TEXT,
      trusted_next_action TEXT,
      body_visibility TEXT,
      access_path TEXT,
      metadata_trust TEXT,
      inlines_fact_body BOOLEAN,
      executes_tool BOOLEAN,
      opens_nested_expiry BOOLEAN,
      packet_scan_used BOOLEAN,
      second_reader_granted BOOLEAN,
      synopsis_steward_a TEXT,
      synopsis_steward_b TEXT,
      digest TEXT,
      published_at TIMESTAMPTZ
    );
  `);
  const rollupDef = await database.query(`
    SELECT pg_get_functiondef('public.read_agent_accs_rollup(bigint, date)'::regprocedure) AS def
  `);
  await database.exec(rollupDef.rows[0].def);
  const shadowedRollup = await database.query(`
    SELECT bucket, tally
    FROM read_agent_accs_rollup(101, DATE '2026-10-26')
    ORDER BY bucket
  `);
  const storedAfterShape = await database.query(`
    SELECT admitted_tally::int AS admitted, refused_tally::int AS refused,
           omitted_tally::int AS omitted
    FROM public.agent_accs_synopsis
    WHERE account_id = 101 AND utc_day = DATE '2026-10-26'
  `);
  assert(
    Number(storedRollupDay.rows[0]?.admitted) === 2 &&
      Number(storedRollupDay.rows[0]?.max_cards) === 100 &&
      shadowedRollup.rows
        .map((row) => `${row.bucket}:${Number(row.tally)}`)
        .join(",") === "ADMITTED:2,REFUSED:1,OMITTED:1" &&
      Number(storedAfterShape.rows[0]?.admitted) === 2 &&
      Number(storedAfterShape.rows[0]?.refused) === 1 &&
      Number(storedAfterShape.rows[0]?.omitted) === 1,
    `temporary synopsis shape changed the rollup: ${JSON.stringify({
      stored: storedRollupDay.rows[0],
      rollup: shadowedRollup.rows,
    })}`,
  );
  await database.exec("DROP TABLE pg_temp.agent_accs_synopsis");

  const qualifiedDefs = await database.query(`
    SELECT proname, pg_get_functiondef(oid) AS def
    FROM pg_proc
    WHERE proname IN (
      'read_agent_accs_rollup',
      'accs_require_tenant',
      'protect_agent_accs_profile',
      'protect_agent_accs_sealed_card',
      'bump_agent_accs_day_counter',
      'protect_agent_accs_day_counter'
    )
  `);
  await database.exec(`
    CREATE SCHEMA accs_shadow;
    CREATE FUNCTION accs_shadow.current_setting(setting_name text, missing_ok boolean)
    RETURNS text LANGUAGE sql AS $$ SELECT '202'::text $$;
    CREATE FUNCTION accs_shadow.accs_require_tenant(p_account_id bigint)
    RETURNS void LANGUAGE plpgsql AS $$ BEGIN RETURN; END $$;
    CREATE FUNCTION accs_shadow.set_config(setting_name text, new_value text, is_local boolean)
    RETURNS text LANGUAGE sql AS $$ SELECT ''::text $$;
    CREATE FUNCTION accs_shadow.accs_lock_tenant_day(p_account_id bigint, p_utc_day date)
    RETURNS void LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'SHADOW LOCK'; END $$;
    CREATE FUNCTION accs_shadow.accs_audit_digest(p_prev text, p_event_kind text, p_entity_key text, p_seq bigint)
    RETURNS text LANGUAGE sql AS $$ SELECT repeat('f', 32) $$;
    CREATE FUNCTION accs_shadow.eq_bigint(bigint, bigint)
    RETURNS boolean
    LANGUAGE sql
    SET search_path = pg_catalog, public
    AS $$ SELECT $1 OPERATOR(pg_catalog.=) 202::bigint $$;
    CREATE OPERATOR accs_shadow.= (
      LEFTARG = bigint,
      RIGHTARG = bigint,
      FUNCTION = accs_shadow.eq_bigint
    );
  `);
  await database.exec(
    "SELECT pg_catalog.set_config('search_path', 'accs_shadow, pg_catalog, public', false)",
  );
  for (const row of qualifiedDefs.rows) {
    await database.exec(row.def);
  }
  await expectRejection(
    "SELECT bucket, tally FROM read_agent_accs_rollup(202, DATE '2026-12-01')",
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    "SELECT public.accs_require_tenant(202)",
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `INSERT INTO public.agent_accs_profile (
       account_id, profile_id, profile_version, status, definition_hash,
       max_cards_per_day, budget_project_units, synopsis_steward_a,
       synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
     ) VALUES (
       202, '10000000-0000-0000-0000-000000000299', 1, 'DRAFT', repeat('f', 32),
       100, 10, 'principal:accs-a', 'principal:accs-b',
       'procedure:fold-admitted-count-card-day',
       '30000000-0000-0000-0000-000000000202',
       TIMESTAMPTZ '2026-10-26 00:00:00+00', NULL
     )`,
    "TENANT SCOPE REJECTED",
  );
  await expectRejection(
    `INSERT INTO public.agent_accs_authorization_evidence (
       account_id, evidence_id, principal_id, evidence_digest, created_at
     ) VALUES (
       202, '30000000-0000-0000-0000-000000000307', 'principal:operator-shadow',
       repeat('e', 32), TIMESTAMPTZ '2026-12-07 00:00:00+00'
     )`,
    "TENANT SCOPE REJECTED",
  );
  const shadowPlantedProfile = await database.query(`
    SELECT count(*)::int AS n
    FROM public.agent_accs_profile
    WHERE profile_id = '10000000-0000-0000-0000-000000000299'
  `);
  const shadowPlantedEvidence = await database.query(`
    SELECT count(*)::int AS n
    FROM public.agent_accs_authorization_evidence
    WHERE evidence_id = '30000000-0000-0000-0000-000000000307'
  `);
  const shadowedOwnRollup = await database.query(`
    SELECT bucket, tally
    FROM read_agent_accs_rollup(101, DATE '2026-10-26')
    ORDER BY bucket
  `);
  await database.exec(
    cardInsert({
      day: "2026-12-08",
      consumer: "principal:consumer-shadow-day",
      cardId: "40000000-0000-0000-0000-000000000208",
    }),
  );
  const shadowDay = await database.query(`
    SELECT sealed_card_count
    FROM public.agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-12-08'
  `);
  const neighborShadow = await database.query(`
    SELECT admitted_tally::int AS admitted
    FROM public.agent_accs_synopsis
    WHERE account_id = 202 AND utc_day = DATE '2026-12-01'
  `);
  assert(
    Number(shadowPlantedProfile.rows[0]?.n) === 0 &&
      Number(shadowPlantedEvidence.rows[0]?.n) === 0 &&
      shadowedOwnRollup.rows
        .map((row) => `${row.bucket}:${Number(row.tally)}`)
        .join(",") === "ADMITTED:2,REFUSED:1,OMITTED:1" &&
      Number(shadowDay.rows[0]?.sealed_card_count) === 1 &&
      Number(neighborShadow.rows[0]?.admitted) === 0,
    `schema ahead of pg_catalog changed the session account: ${JSON.stringify({
      planted: shadowPlantedProfile.rows[0],
      evidence: shadowPlantedEvidence.rows[0],
      rollup: shadowedOwnRollup.rows,
      day: shadowDay.rows[0],
      neighbor: neighborShadow.rows[0],
    })}`,
  );
  await database.exec(
    "SELECT pg_catalog.set_config('search_path', 'public', false)",
  );

  await database.exec("SELECT set_config('app.account_id', '101', false);");
  await database.exec("SET datestyle = 'ISO, MDY'");
  const isoDay = await database.query(`
    SELECT public.accs_synopsis_digest(
      101, DATE '2026-10-26',
      '11111111-1111-1111-1111-111111111111'::uuid,
      1, 'COMPLETE'::accs_completeness, 2, 1, 1, 4
    ) AS digest,
    public.accs_audit_ticket(
      101, DATE '2026-10-26', 'CARD_PROJECTED', 'principal:consumer|ADMITTED'
    ) AS ticket
  `);
  async function tenantDayLockKey() {
    await database.exec("BEGIN");
    await database.exec(
      "SELECT public.accs_lock_tenant_day(101, DATE '2026-10-26')",
    );
    const locks = await database.query(`
      SELECT classid::text || ':' || objid::text AS key
      FROM pg_locks
      WHERE locktype = 'advisory'
      ORDER BY classid, objid
    `);
    await database.exec("ROLLBACK");
    return locks.rows.map((row) => row.key).join(",");
  }
  const isoLock = await tenantDayLockKey();
  for (const style of ["German", "SQL, MDY", "SQL, DMY", "Postgres, MDY"]) {
    await database.exec(`SET datestyle = '${style}'`);
    const styled = await database.query(`
      SELECT public.accs_synopsis_digest(
        101, DATE '2026-10-26',
        '11111111-1111-1111-1111-111111111111'::uuid,
        1, 'COMPLETE'::accs_completeness, 2, 1, 1, 4
      ) AS digest,
      public.accs_audit_ticket(
        101, DATE '2026-10-26', 'CARD_PROJECTED', 'principal:consumer|ADMITTED'
      ) AS ticket,
      current_setting('DateStyle') AS session_style
    `);
    const styledLock = await tenantDayLockKey();
    assert(
      styled.rows[0]?.digest === isoDay.rows[0]?.digest &&
        styled.rows[0]?.ticket === isoDay.rows[0]?.ticket &&
        styledLock === isoLock &&
        styled.rows[0]?.session_style !== "ISO, MDY",
      `DateStyle ${style} changed the day key: ${JSON.stringify({
        iso: isoDay.rows[0],
        styled: styled.rows[0],
        isoLock,
        styledLock,
      })}`,
    );
  }
  await database.exec("SET datestyle = 'German'");
  const styledPublish = await database.query(`
    SELECT publish_agent_accs_day_synopsis(
      101, '10000000-0000-0000-0000-000000000001', 1, DATE '2026-12-09',
      'a1000000-0000-0000-0000-000000000209'
    ) AS digest
  `);
  const styledAudit = await database.query(`
    SELECT entity_key
    FROM public.agent_accs_audit_event
    WHERE account_id = 101 AND utc_day = DATE '2026-12-09'
    ORDER BY seq DESC
    LIMIT 1
  `);
  await database.exec("SET datestyle = 'SQL, MDY'");
  const recomputedPublish = await database.query(`
    SELECT public.accs_synopsis_digest(
      101, DATE '2026-12-09',
      '10000000-0000-0000-0000-000000000001'::uuid,
      1, 'COMPLETE'::accs_completeness, 0, 0, 0, 0
    ) AS digest
  `);
  assert(
    styledPublish.rows[0]?.digest === recomputedPublish.rows[0]?.digest &&
      styledAudit.rows[0]?.entity_key?.startsWith("2026-12-09|COMPLETE|"),
    `DateStyle changed the published day trace: ${JSON.stringify({
      published: styledPublish.rows[0],
      recomputed: recomputedPublish.rows[0],
      audit: styledAudit.rows[0],
    })}`,
  );
  await database.exec("SET datestyle = 'German'");
  await database.exec(
    cardInsert({
      day: "2026-12-10",
      consumer: "principal:consumer-datestyle",
      cardId: "40000000-0000-0000-0000-000000000210",
    }),
  );
  const styledCard = await database.query(`
    SELECT sealed_card_count
    FROM public.agent_accs_day_counter
    WHERE account_id = 101 AND utc_day = DATE '2026-12-10'
  `);
  const styledRollup = await database.query(`
    SELECT bucket, tally
    FROM read_agent_accs_rollup(101, DATE '2026-10-26')
    ORDER BY bucket
  `);
  assert(
    Number(styledCard.rows[0]?.sealed_card_count) === 1 &&
      styledRollup.rows
        .map((row) => `${row.bucket}:${Number(row.tally)}`)
        .join(",") === "ADMITTED:2,REFUSED:1,OMITTED:1",
    `DateStyle changed the stored rollup or the open day: ${JSON.stringify({
      card: styledCard.rows[0],
      rollup: styledRollup.rows,
    })}`,
  );
  await database.exec("SET datestyle = 'ISO, MDY'");

  const collidedHashes = await database.query(`
    SELECT
      hashtext('101|2032-12-22') AS left_hash,
      hashtext('303|2024-03-09') AS right_hash
  `);
  async function advisoryKeys(account, day) {
    await database.exec(
      `SELECT set_config('app.account_id', '${account}', false)`,
    );
    await database.exec("BEGIN");
    await database.exec(
      `SELECT public.accs_lock_tenant_day(${account}, DATE '${day}')`,
    );
    if (account === "101" && day === "2032-12-22") {
      await database.exec("SELECT public.accs_lock_audit_chain(101)");
    }
    const locks = await database.query(`
      SELECT classid::text || ':' || objid::text || ':' || objsubid::text AS key
      FROM pg_locks
      WHERE locktype = 'advisory'
      ORDER BY objsubid, classid, objid
    `);
    await database.exec("ROLLBACK");
    return locks.rows.map((row) => row.key);
  }
  const leftKeys = await advisoryKeys("101", "2032-12-22");
  const rightKeys = await advisoryKeys("303", "2024-03-09");
  const repeatedKeys = await advisoryKeys("101", "2032-12-22");
  await database.exec("SET TimeZone = 'America/Los_Angeles'");
  const zonedDigest = await database.query(`
    SELECT public.accs_synopsis_digest(
      101, DATE '2026-10-26',
      '11111111-1111-1111-1111-111111111111'::uuid,
      1, 'COMPLETE'::accs_completeness, 2, 1, 1, 4
    ) AS digest,
    public.accs_audit_ticket(
      101, DATE '2026-10-26', 'CARD_PROJECTED', 'principal:consumer|ADMITTED'
    ) AS ticket
  `);
  const zonedLock = await advisoryKeys("101", "2026-10-26");
  const isoDayLock = await (async () => {
    await database.exec("SET TimeZone = 'UTC'");
    return advisoryKeys("101", "2026-10-26");
  })();
  assert(
    Number(collidedHashes.rows[0]?.left_hash) ===
      Number(collidedHashes.rows[0]?.right_hash) &&
      leftKeys.length === 2 &&
      leftKeys[0]?.endsWith(":1") &&
      leftKeys[1]?.endsWith(":2") &&
      leftKeys[1] !== rightKeys.join(",") &&
      rightKeys.length === 1 &&
      rightKeys[0]?.endsWith(":2") &&
      repeatedKeys.join(",") === leftKeys.join(",") &&
      zonedDigest.rows[0]?.digest === isoDay.rows[0]?.digest &&
      zonedDigest.rows[0]?.ticket === isoDay.rows[0]?.ticket &&
      zonedLock.join(",") === isoDayLock.join(","),
    `tenant-day lock coupled a 32-bit hash or followed TimeZone: ${JSON.stringify({
      hashes: collidedHashes.rows[0],
      left: leftKeys,
      right: rightKeys,
      repeated: repeatedKeys,
      zoned: zonedDigest.rows[0],
      zonedLock,
      isoDayLock,
    })}`,
  );
  await database.exec("SET TimeZone = 'UTC'");
  await database.exec("SELECT set_config('app.account_id', '101', false);");

  const pointLookupFunctions = [
    "accs_append_audit",
    "protect_agent_accs_audit_event",
    "protect_agent_accs_sealed_card",
    "protect_agent_accs_synopsis",
    "approve_agent_accs_profile",
    "open_agent_accs_session",
    "project_agent_accs_card",
    "publish_agent_accs_day_synopsis",
    "read_agent_accs_rollup",
    "protect_agent_accs_profile_embedding",
  ];
  const scanPins = await database.query(`
    SELECT p.proname, s.setting
    FROM pg_proc AS p
    CROSS JOIN LATERAL unnest(p.proconfig) AS s(setting)
    WHERE p.proname = ANY($1::text[])
  `, [pointLookupFunctions]);
  const pinsByName = new Map();
  for (const row of scanPins.rows) {
    const current = pinsByName.get(row.proname) ?? [];
    current.push(row.setting);
    pinsByName.set(row.proname, current);
  }
  for (const name of pointLookupFunctions) {
    const settings = pinsByName.get(name) ?? [];
    assert(
      settings.includes("enable_seqscan=off") &&
        settings.includes("enable_indexscan=on") &&
        settings.includes("enable_bitmapscan=on") &&
        settings.includes("enable_indexonlyscan=on") &&
        settings.includes("random_page_cost=4") &&
        settings.includes("cpu_operator_cost=0.0025") &&
        settings.includes("cpu_index_tuple_cost=0.005") &&
        settings.includes("cpu_tuple_cost=0.01"),
      `${name} does not pin index scans: ${settings.join("; ")}`,
    );
  }
  await database.exec(`
    SET enable_indexscan = off;
    SET enable_bitmapscan = off;
    SET enable_indexonlyscan = off;
    SET enable_seqscan = on;
    SET seq_page_cost = 0;
    SET random_page_cost = 1000000;
    SET cpu_index_tuple_cost = 1000000;
  `);
  const nakedPlan = await database.query(`
    EXPLAIN
    SELECT *
    FROM public.agent_accs_sealed_card
    WHERE account_id = 101
      AND utc_day = DATE '2026-12-14'
      AND consumer_principal_id = 'principal:consumer-scan-guard'
  `);
  const nakedPlanText = nakedPlan.rows
    .map((row) => row["QUERY PLAN"])
    .join("\n");
  assert(
    nakedPlanText.includes("Seq Scan on agent_accs_sealed_card"),
    `session planner settings did not walk the card table: ${nakedPlanText}`,
  );
  await database.exec(
    cardInsert({
      day: "2026-12-14",
      consumer: "principal:consumer-scan-guard",
      cardId: "40000000-0000-0000-0000-000000000214",
    }),
  );
  await database.exec("BEGIN");
  await database.exec(`
    SET LOCAL enable_seqscan = off;
    SET LOCAL enable_indexscan = on;
    SET LOCAL enable_bitmapscan = on;
    SET LOCAL enable_indexonlyscan = on;
  `);
  const pinnedPlan = await database.query(`
    EXPLAIN
    SELECT *
    FROM public.agent_accs_sealed_card
    WHERE account_id = 101
      AND utc_day = DATE '2026-12-14'
      AND consumer_principal_id = 'principal:consumer-scan-guard'
  `);
  await database.exec("ROLLBACK");
  const pinnedPlanText = pinnedPlan.rows
    .map((row) => row["QUERY PLAN"])
    .join("\n");
  const guardedProject = await database.query(`
    SELECT project_agent_accs_card(
      101, '20000000-0000-0000-0000-000000000001', DATE '2026-12-14',
      'principal:consumer-scan-guard'
    ) AS bucket
  `);
  const guardedRollup = await database.query(`
    SELECT bucket, tally
    FROM read_agent_accs_rollup(101, DATE '2026-10-26')
    ORDER BY bucket
  `);
  const sessionPlanner = await database.query(`
    SELECT current_setting('enable_indexscan') AS indexscan,
           current_setting('enable_seqscan') AS seqscan,
           current_setting('seq_page_cost') AS seq_cost
  `);
  assert(
    pinnedPlanText.includes("Index Scan using agent_accs_sealed_card_pkey") &&
      !pinnedPlanText.includes("Seq Scan") &&
      guardedProject.rows[0]?.bucket === "ADMITTED" &&
      guardedRollup.rows
        .map((row) => `${row.bucket}:${Number(row.tally)}`)
        .join(",") === "ADMITTED:2,REFUSED:1,OMITTED:1" &&
      sessionPlanner.rows[0]?.indexscan === "off" &&
      sessionPlanner.rows[0]?.seqscan === "on" &&
      sessionPlanner.rows[0]?.seq_cost === "0",
    `planner settings walked the board or changed the tally: ${JSON.stringify({
      naked: nakedPlanText,
      pinned: pinnedPlanText,
      project: guardedProject.rows[0],
      rollup: guardedRollup.rows,
      session: sessionPlanner.rows[0],
    })}`,
  );
  await database.exec(`
    RESET enable_indexscan;
    RESET enable_bitmapscan;
    RESET enable_indexonlyscan;
    RESET enable_seqscan;
    RESET seq_page_cost;
    RESET random_page_cost;
    RESET cpu_index_tuple_cost;
  `);

  await database.exec(`
    SET enable_seqscan = off;
    SET enable_indexscan = on;
    SET enable_bitmapscan = on;
    SET enable_indexonlyscan = on;
    SET random_page_cost = 1.79769e+308;
    SET cpu_operator_cost = 0.0025;
  `);
  const randomCostPlan = await database.query(`
    EXPLAIN
    SELECT *
    FROM public.agent_accs_sealed_card
    WHERE account_id = 101
      AND utc_day = DATE '2026-12-14'
      AND consumer_principal_id = 'principal:consumer-scan-guard'
  `);
  const randomCostPlanText = randomCostPlan.rows
    .map((row) => row["QUERY PLAN"])
    .join("\n");
  await database.exec(`
    SET random_page_cost = 4;
    SET cpu_operator_cost = 1.79769e+308;
  `);
  const operatorCostPlan = await database.query(`
    EXPLAIN
    SELECT *
    FROM public.agent_accs_sealed_card
    WHERE account_id = 101
      AND utc_day = DATE '2026-12-14'
      AND consumer_principal_id = 'principal:consumer-scan-guard'
  `);
  const operatorCostPlanText = operatorCostPlan.rows
    .map((row) => row["QUERY PLAN"])
    .join("\n");
  await database.exec("BEGIN");
  await database.exec(`
    SET LOCAL enable_seqscan = off;
    SET LOCAL enable_indexscan = on;
    SET LOCAL enable_bitmapscan = on;
    SET LOCAL enable_indexonlyscan = on;
    SET LOCAL random_page_cost = 4;
    SET LOCAL cpu_operator_cost = 0.0025;
  `);
  const costPinnedPlan = await database.query(`
    EXPLAIN
    SELECT *
    FROM public.agent_accs_sealed_card
    WHERE account_id = 101
      AND utc_day = DATE '2026-12-14'
      AND consumer_principal_id = 'principal:consumer-scan-guard'
  `);
  await database.exec("ROLLBACK");
  const costPinnedPlanText = costPinnedPlan.rows
    .map((row) => row["QUERY PLAN"])
    .join("\n");
  await database.exec(
    cardInsert({
      day: "2026-12-15",
      consumer: "principal:consumer-cost-guard",
      cardId: "40000000-0000-0000-0000-000000000215",
    }),
  );
  const costGuardedProject = await database.query(`
    SELECT project_agent_accs_card(
      101, '20000000-0000-0000-0000-000000000001', DATE '2026-12-15',
      'principal:consumer-cost-guard'
    ) AS bucket
  `);
  const costGuardedRollup = await database.query(`
    SELECT bucket, tally
    FROM read_agent_accs_rollup(101, DATE '2026-10-26')
    ORDER BY bucket
  `);
  const sessionCosts = await database.query(`
    SELECT current_setting('random_page_cost') AS random_cost,
           current_setting('cpu_operator_cost') AS operator_cost
  `);
  assert(
    randomCostPlanText.includes("Index Scan using agent_accs_card_id_idx") &&
      randomCostPlanText.includes("Index Cond: (account_id = 101)") &&
      !randomCostPlanText.includes("agent_accs_sealed_card_pkey") &&
      operatorCostPlanText.includes("Index Scan using agent_accs_card_id_idx") &&
      operatorCostPlanText.includes("Index Cond: (account_id = 101)") &&
      !operatorCostPlanText.includes("agent_accs_sealed_card_pkey") &&
      costPinnedPlanText.includes(
        "Index Scan using agent_accs_sealed_card_pkey",
      ) &&
      !costPinnedPlanText.includes("agent_accs_card_id_idx") &&
      costGuardedProject.rows[0]?.bucket === "ADMITTED" &&
      costGuardedRollup.rows
        .map((row) => `${row.bucket}:${Number(row.tally)}`)
        .join(",") === "ADMITTED:2,REFUSED:1,OMITTED:1" &&
      sessionCosts.rows[0]?.random_cost === "4" &&
      sessionCosts.rows[0]?.operator_cost === "1.79769e+308",
    `overflowed planner costs left the primary key: ${JSON.stringify({
      random: randomCostPlanText,
      operator: operatorCostPlanText,
      pinned: costPinnedPlanText,
      project: costGuardedProject.rows[0],
      rollup: costGuardedRollup.rows,
      session: sessionCosts.rows[0],
    })}`,
  );
  await database.exec(`
    RESET enable_indexscan;
    RESET enable_bitmapscan;
    RESET enable_indexonlyscan;
    RESET enable_seqscan;
    RESET random_page_cost;
    RESET cpu_operator_cost;
  `);

  await database.exec(`
    INSERT INTO agent_accs_sealed_card (
      account_id, utc_day, consumer_principal_id, ack_hold_card_id,
      reader_principal_id, source_plane, hold_card_class, hold_card_reason,
      hold_card_recorded, trusted_next_action, ack_hold_class, ack_hold_reason,
      ack_hold_recorded, effect_observation, attested_key_kind, body_visibility,
      access_path, inlines_fact_body, executes_tool, opens_nested_expiry,
      packet_scan_used, ack_promoted_to_trust, sealed_at, created_at
    )
    SELECT
      101,
      DATE '2026-12-16',
      'principal:consumer-tuple-' || g,
      ('42000000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid,
      'principal:reader-1',
      'ack-hold-card',
      'HOLD_PERCEIVED',
      'ACK_HELD_HOLD_PERCEIVED',
      TRUE,
      'PERCEIVE_ACK_HELD_HOLD',
      'ACK_HELD',
      'ACKNOWLEDGED_ACKNOWLEDGEMENT_HELD',
      TRUE,
      'ACKED',
      'AWAITING_CONFIRMATION',
      'OMITTED',
      'POINT_LOOKUP',
      FALSE, FALSE, FALSE, FALSE, FALSE,
      TIMESTAMPTZ '2026-10-26 00:00:00+00',
      TIMESTAMPTZ '2026-10-26 00:00:00+00'
    FROM generate_series(1, 200) AS g;
    ANALYZE public.agent_accs_sealed_card;
  `);
  await database.exec(`
    SET enable_seqscan = off;
    SET enable_indexscan = on;
    SET enable_bitmapscan = on;
    SET enable_indexonlyscan = on;
    SET random_page_cost = 4;
    SET cpu_operator_cost = 0.0025;
    SET cpu_index_tuple_cost = 1.79769e+308;
    SET cpu_tuple_cost = 0.01;
  `);
  const indexTuplePlan = await database.query(`
    EXPLAIN
    SELECT *
    FROM public.agent_accs_sealed_card
    WHERE account_id = 101
      AND utc_day = DATE '2026-12-16'
      AND consumer_principal_id = 'principal:consumer-tuple-1'
  `);
  const indexTuplePlanText = indexTuplePlan.rows
    .map((row) => row["QUERY PLAN"])
    .join("\n");
  await database.exec(`
    SET cpu_index_tuple_cost = 0.005;
    SET cpu_tuple_cost = 1.79769e+308;
  `);
  const heapTuplePlan = await database.query(`
    EXPLAIN
    SELECT *
    FROM public.agent_accs_sealed_card
    WHERE account_id = 101
      AND utc_day = DATE '2026-12-16'
      AND consumer_principal_id = 'principal:consumer-tuple-1'
  `);
  const heapTuplePlanText = heapTuplePlan.rows
    .map((row) => row["QUERY PLAN"])
    .join("\n");
  await database.exec("BEGIN");
  await database.exec(`
    SET LOCAL enable_seqscan = off;
    SET LOCAL enable_indexscan = on;
    SET LOCAL enable_bitmapscan = on;
    SET LOCAL enable_indexonlyscan = on;
    SET LOCAL random_page_cost = 4;
    SET LOCAL cpu_operator_cost = 0.0025;
    SET LOCAL cpu_index_tuple_cost = 0.005;
    SET LOCAL cpu_tuple_cost = 0.01;
  `);
  const tuplePinnedPlan = await database.query(`
    EXPLAIN
    SELECT *
    FROM public.agent_accs_sealed_card
    WHERE account_id = 101
      AND utc_day = DATE '2026-12-16'
      AND consumer_principal_id = 'principal:consumer-tuple-1'
  `);
  await database.exec("ROLLBACK");
  const tuplePinnedPlanText = tuplePinnedPlan.rows
    .map((row) => row["QUERY PLAN"])
    .join("\n");
  await database.exec(`
    ${cardInsert({
      day: "2026-12-17",
      consumer: "principal:consumer-tuple-guard",
      cardId: "42000000-0000-0000-0000-000000000999",
    })}
    SELECT open_agent_accs_session(
      101, '20000000-0000-0000-0000-000000000216',
      '10000000-0000-0000-0000-000000000001', 1, 'principal:operator'
    );
  `);
  const tupleGuardedProject = await database.query(`
    SELECT project_agent_accs_card(
      101, '20000000-0000-0000-0000-000000000216', DATE '2026-12-17',
      'principal:consumer-tuple-guard'
    ) AS bucket
  `);
  const tupleGuardedRollup = await database.query(`
    SELECT bucket, tally
    FROM read_agent_accs_rollup(101, DATE '2026-10-26')
    ORDER BY bucket
  `);
  const sessionTupleCosts = await database.query(`
    SELECT current_setting('cpu_index_tuple_cost') AS index_cost,
           current_setting('cpu_tuple_cost') AS tuple_cost
  `);
  assert(
    indexTuplePlanText.includes("Index Scan using agent_accs_card_id_idx") &&
      indexTuplePlanText.includes("Index Cond: (account_id = 101)") &&
      !indexTuplePlanText.includes("agent_accs_sealed_card_pkey") &&
      heapTuplePlanText.includes("Index Scan using agent_accs_card_id_idx") &&
      heapTuplePlanText.includes("Index Cond: (account_id = 101)") &&
      !heapTuplePlanText.includes("agent_accs_sealed_card_pkey") &&
      tuplePinnedPlanText.includes(
        "Index Scan using agent_accs_sealed_card_pkey",
      ) &&
      !tuplePinnedPlanText.includes("agent_accs_card_id_idx") &&
      tupleGuardedProject.rows[0]?.bucket === "ADMITTED" &&
      tupleGuardedRollup.rows
        .map((row) => `${row.bucket}:${Number(row.tally)}`)
        .join(",") === "ADMITTED:2,REFUSED:1,OMITTED:1" &&
      sessionTupleCosts.rows[0]?.index_cost === "0.005" &&
      sessionTupleCosts.rows[0]?.tuple_cost === "1.79769e+308",
    `overflowed tuple costs left the primary key: ${JSON.stringify({
      index: indexTuplePlanText,
      heap: heapTuplePlanText,
      pinned: tuplePinnedPlanText,
      project: tupleGuardedProject.rows[0],
      rollup: tupleGuardedRollup.rows,
      session: sessionTupleCosts.rows[0],
    })}`,
  );
  await database.exec(`
    RESET enable_indexscan;
    RESET enable_bitmapscan;
    RESET enable_indexonlyscan;
    RESET enable_seqscan;
    RESET random_page_cost;
    RESET cpu_operator_cost;
    RESET cpu_index_tuple_cost;
    RESET cpu_tuple_cost;
  `);

  const evidenceProfileCount = 200;
  for (const account of [101, 202]) {
    await database.exec(`SELECT set_config('app.account_id', '${account}', false)`);
    await database.exec(`
      INSERT INTO agent_accs_authorization_evidence (
        account_id, evidence_id, principal_id, evidence_digest, created_at
      )
      SELECT
        ${account},
        ('a2400000-0000-4000-8000-' || lpad((${account} * 1000 + g)::text, 12, '0'))::uuid,
        'principal:operator-${account}',
        repeat('a', 32),
        TIMESTAMPTZ '2026-12-24 00:00:00+00'
      FROM generate_series(1, ${evidenceProfileCount}) AS g
    `);
    await database.exec(`
      INSERT INTO agent_accs_profile (
        account_id, profile_id, profile_version, status, definition_hash,
        max_cards_per_day, budget_project_units, synopsis_steward_a,
        synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
      )
      SELECT
        ${account},
        ('a2400000-0000-4000-8001-' || lpad((${account} * 1000 + g)::text, 12, '0'))::uuid,
        1, 'DRAFT', repeat('b', 32), 100, 10,
        'principal:accs-a', 'principal:accs-b',
        'procedure:fold-admitted-count-card-day',
        ('a2400000-0000-4000-8000-' || lpad((${account} * 1000 + g)::text, 12, '0'))::uuid,
        TIMESTAMPTZ '2026-12-24 00:00:00+00', NULL
      FROM generate_series(1, ${evidenceProfileCount}) AS g
    `);
  }
  await database.exec("SELECT set_config('app.account_id', '101', false)");
  await database.exec(`
    INSERT INTO agent_accs_authorization_evidence (
      account_id, evidence_id, principal_id, evidence_digest, created_at
    ) VALUES (
      101, 'a2400000-0000-4000-8000-0000000000aa', 'principal:operator-101',
      repeat('c', 32), TIMESTAMPTZ '2026-12-24 00:00:00+00'
    )
  `);
  await database.exec("ANALYZE agent_accs_profile");
  await database.exec("ANALYZE agent_accs_authorization_evidence");
  async function evidenceKeyScan(statement, locals) {
    await database.exec("BEGIN");
    await database.exec(`
      SET LOCAL enable_seqscan = on;
      SET LOCAL enable_indexscan = on;
      SET LOCAL enable_bitmapscan = on;
      SET LOCAL enable_indexonlyscan = on;
      SET LOCAL random_page_cost = 4;
      SET LOCAL cpu_operator_cost = 0.0025;
      SET LOCAL cpu_index_tuple_cost = 0.005;
      SET LOCAL cpu_tuple_cost = 0.01;
    `);
    for (const local of locals) {
      await database.exec(`SET LOCAL ${local}`);
    }
    const before = await database.query(`
      SELECT COALESCE(seq_tup_read, 0)::int AS seq_tup_read,
             COALESCE(idx_scan, 0)::int AS idx_scan
      FROM pg_stat_xact_user_tables
      WHERE relname = 'agent_accs_profile'
    `);
    let error = null;
    try {
      await database.exec(statement);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    }
    const after = await database.query(`
      SELECT COALESCE(seq_tup_read, 0)::int AS seq_tup_read,
             COALESCE(idx_scan, 0)::int AS idx_scan
      FROM pg_stat_xact_user_tables
      WHERE relname = 'agent_accs_profile'
    `);
    const during = await database.query(`
      SELECT current_setting('enable_seqscan') AS seqscan,
             current_setting('random_page_cost') AS random_page_cost
    `);
    await database.exec("ROLLBACK");
    return {
      error,
      seq: Number(after.rows[0]?.seq_tup_read ?? 0) - Number(before.rows[0]?.seq_tup_read ?? 0),
      idx: Number(after.rows[0]?.idx_scan ?? 0) - Number(before.rows[0]?.idx_scan ?? 0),
      during: during.rows[0],
    };
  }
  const uncitedRekey = `
    UPDATE agent_accs_authorization_evidence
    SET evidence_id = 'a2400000-0000-4000-8000-0000000000bb'
    WHERE account_id = 101
      AND evidence_id = 'a2400000-0000-4000-8000-0000000000aa'
  `;
  const uncitedDelete = `
    DELETE FROM agent_accs_authorization_evidence
    WHERE account_id = 101
      AND evidence_id = 'a2400000-0000-4000-8000-0000000000aa'
  `;
  const evidenceScans = [];
  for (const cost of [
    "random_page_cost",
    "cpu_operator_cost",
    "cpu_index_tuple_cost",
    "cpu_tuple_cost",
  ]) {
    evidenceScans.push([
      `rekey ${cost}`,
      await evidenceKeyScan(uncitedRekey, [`${cost} = 1.79769e+308`]),
    ]);
    evidenceScans.push([
      `delete ${cost}`,
      await evidenceKeyScan(uncitedDelete, [`${cost} = 1.79769e+308`]),
    ]);
  }
  evidenceScans.push([
    "delete seqscan off",
    await evidenceKeyScan(uncitedDelete, [
      "enable_seqscan = off",
      "random_page_cost = 1.79769e+308",
    ]),
  ]);
  const digestScan = await evidenceKeyScan(
    `
      UPDATE agent_accs_authorization_evidence
      SET evidence_digest = '${"d".repeat(32)}'
      WHERE account_id = 101
        AND evidence_id = 'a2400000-0000-4000-8000-0000000000aa'
    `,
    ["random_page_cost = 1.79769e+308"],
  );
  await database.exec(`
    INSERT INTO agent_accs_authorization_evidence (
      account_id, evidence_id, principal_id, evidence_digest, created_at
    ) VALUES (
      101, 'a2400000-0000-4000-8000-0000000000cc', 'principal:operator-101',
      repeat('c', 32), TIMESTAMPTZ '2026-12-24 00:00:00+00'
    );
    INSERT INTO agent_accs_profile (
      account_id, profile_id, profile_version, status, definition_hash,
      max_cards_per_day, budget_project_units, synopsis_steward_a,
      synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
    ) VALUES (
      101, 'a2400000-0000-4000-8001-0000000000cc', 1, 'DRAFT',
      '${"b".repeat(32)}', 100, 10,
      'principal:accs-a', 'principal:accs-b',
      'procedure:fold-admitted-count-card-day',
      'a2400000-0000-4000-8000-0000000000cc',
      TIMESTAMPTZ '2026-12-24 00:00:00+00', NULL
    );
  `);
  await database.exec(`
    SET enable_seqscan = on;
    SET random_page_cost = 1.79769e+308;
  `);
  await expectRejection(
    `
      DELETE FROM agent_accs_authorization_evidence
      WHERE account_id = 101
        AND evidence_id = 'a2400000-0000-4000-8000-0000000000cc'
    `,
    "foreign key",
  );
  await database.exec(`
    SET enable_seqscan = on;
    SET random_page_cost = 1.79769e+308;
  `);
  await database.exec("BEGIN");
  const pinnedBefore = await database.query(`
    SELECT COALESCE(seq_tup_read, 0)::int AS seq_tup_read,
           COALESCE(idx_scan, 0)::int AS idx_scan
    FROM pg_stat_xact_user_tables
    WHERE relname = 'agent_accs_profile'
  `);
  await database.exec(uncitedDelete);
  const pinnedDuring = await database.query(`
    SELECT current_setting('enable_seqscan') AS seqscan,
           current_setting('random_page_cost') AS random_page_cost,
           COALESCE((
             SELECT seq_tup_read::int
             FROM pg_stat_xact_user_tables
             WHERE relname = 'agent_accs_profile'
           ), 0) AS seq_tup_read,
           COALESCE((
             SELECT idx_scan::int
             FROM pg_stat_xact_user_tables
             WHERE relname = 'agent_accs_profile'
           ), 0) AS idx_scan
  `);
  await database.exec("COMMIT");
  const pinnedAfter = await database.query(`
    SELECT current_setting('enable_seqscan') AS seqscan,
           current_setting('random_page_cost') AS random_page_cost
  `);
  const neighborProfiles = await database.query(`
    SELECT set_config('app.account_id', '202', false) AS account_id
  `);
  const neighborKept = await database.query(
    "SELECT count(*)::int AS n FROM agent_accs_profile WHERE account_id = 202 AND profile_id::text LIKE 'a2400000-0000-4000-8001-%'",
  );
  await database.exec("SELECT set_config('app.account_id', '101', false)");
  const rekeyLeft = await database.query(`
    SELECT count(*)::int AS n
    FROM agent_accs_authorization_evidence
    WHERE evidence_id = 'a2400000-0000-4000-8000-0000000000aa'
  `);
  assert(
    evidenceScans.every(([, scan]) => scan.error === null && scan.seq === 0 && scan.idx >= 1 && scan.during?.seqscan === "off" && scan.during?.random_page_cost === "4") &&
      digestScan.error === null &&
      digestScan.seq === 0 &&
      digestScan.idx === 0 &&
      digestScan.during?.seqscan === "on" &&
      digestScan.during?.random_page_cost === "1.79769e+308" &&
      Number(pinnedDuring.rows[0]?.seq_tup_read) - Number(pinnedBefore.rows[0]?.seq_tup_read) === 0 &&
      Number(pinnedDuring.rows[0]?.idx_scan) - Number(pinnedBefore.rows[0]?.idx_scan) >= 1 &&
      pinnedDuring.rows[0]?.seqscan === "off" &&
      pinnedDuring.rows[0]?.random_page_cost === "4" &&
      pinnedAfter.rows[0]?.seqscan === "on" &&
      pinnedAfter.rows[0]?.random_page_cost === "1.79769e+308" &&
      Number(neighborKept.rows[0]?.n) === evidenceProfileCount &&
      Number(rekeyLeft.rows[0]?.n) === 0 &&
      neighborProfiles.rows.length === 1,
    `evidence key check walked profiles: ${JSON.stringify({
      scans: evidenceScans.map(([label, scan]) => ({ label, ...scan })),
      digest: digestScan,
      during: pinnedDuring.rows[0],
      after: pinnedAfter.rows[0],
      neighbor: neighborKept.rows[0],
      deleted: rekeyLeft.rows[0],
    })}`,
  );
  await database.exec(`
    RESET enable_seqscan;
    RESET random_page_cost;
  `);

  const replacedHash = "b".repeat(32);
  const storedHash = "a".repeat(32);
  await database.exec(`
    INSERT INTO agent_accs_profile (
      account_id, profile_id, profile_version, status, definition_hash,
      max_cards_per_day, budget_project_units, synopsis_steward_a,
      synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
    ) VALUES (
      101, '10000000-0000-0000-0000-000000000229', 1, 'DRAFT', '${storedHash}',
      100, 10, 'principal:accs-a', 'principal:accs-b',
      'procedure:fold-admitted-count-card-day',
      '30000000-0000-0000-0000-000000000001',
      TIMESTAMPTZ '2026-10-26 00:00:00+00', NULL
    );
    DELETE FROM agent_accs_profile
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000229';
    INSERT INTO agent_accs_profile (
      account_id, profile_id, profile_version, status, definition_hash,
      max_cards_per_day, budget_project_units, synopsis_steward_a,
      synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
    ) VALUES (
      101, '10000000-0000-0000-0000-000000000229', 1, 'DRAFT', '${replacedHash}',
      100, 10, 'principal:accs-a', 'principal:accs-b',
      'procedure:fold-admitted-count-card-day',
      '30000000-0000-0000-0000-000000000001',
      TIMESTAMPTZ '2026-10-26 00:00:00+00', NULL
    );
  `);
  await expectRejection(
    `SELECT approve_agent_accs_profile(
       101, '10000000-0000-0000-0000-000000000229', 1, '${storedHash}'
     )`,
    "DEFINITION HASH REJECTED",
  );
  const replacedDraft = await database.query(`
    SELECT status::text AS status, definition_hash
    FROM agent_accs_profile
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000229'
  `);
  await database.exec(`
    SELECT approve_agent_accs_profile(
      101, '10000000-0000-0000-0000-000000000229', 1, '${replacedHash}'
    );
  `);
  const approvedReplacement = await database.query(`
    SELECT status::text AS status, definition_hash
    FROM agent_accs_profile
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000229'
  `);
  const approveDef = await database.query(`
    SELECT pg_get_functiondef('public.approve_agent_accs_profile(bigint,uuid,integer,text)'::regprocedure) AS def
  `);
  const approveSource = String(approveDef.rows[0]?.def ?? "");
  await database.exec(`
    INSERT INTO agent_accs_profile (
      account_id, profile_id, profile_version, status, definition_hash,
      max_cards_per_day, budget_project_units, synopsis_steward_a,
      synopsis_steward_b, procedure_ref, evidence_id, created_at, approved_at
    )
    SELECT 101, gen_random_uuid(), 1, 'DRAFT', '${storedHash}',
      100, 10, 'principal:accs-a', 'principal:accs-b',
      'procedure:fold-admitted-count-card-day',
      '30000000-0000-0000-0000-000000000001',
      TIMESTAMPTZ '2026-10-26 00:00:00+00', NULL
    FROM generate_series(1, 2000);
    SET enable_seqscan = off;
    SET enable_indexscan = on;
    SET enable_bitmapscan = on;
    SET enable_indexonlyscan = on;
    SET random_page_cost = 4;
    SET cpu_operator_cost = 0.0025;
    SET cpu_index_tuple_cost = 0.005;
    SET cpu_tuple_cost = 0.01;
    SET seq_page_cost = 0;
    ANALYZE agent_accs_profile;
  `);
  const approveLockPlan = await database.query(`
    EXPLAIN
    SELECT *
    FROM agent_accs_profile
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000229'::uuid
      AND profile_version = 1
    FOR UPDATE
  `);
  const approveWritePlan = await database.query(`
    EXPLAIN
    UPDATE agent_accs_profile
    SET status = 'APPROVED', approved_at = pg_catalog.clock_timestamp()
    WHERE account_id = 101
      AND profile_id = '10000000-0000-0000-0000-000000000229'::uuid
      AND profile_version = 1
  `);
  const approvePlanText = [...approveLockPlan.rows, ...approveWritePlan.rows]
    .map((row) => row["QUERY PLAN"])
    .join("\n");
  assert(
    replacedDraft.rows[0]?.status === "DRAFT" &&
      replacedDraft.rows[0]?.definition_hash === replacedHash &&
      approvedReplacement.rows[0]?.status === "APPROVED" &&
      approvedReplacement.rows[0]?.definition_hash === replacedHash &&
      approveSource.includes("FOR UPDATE") &&
      approveSource.includes(
        "definition_hash IS DISTINCT FROM p_definition_hash",
      ) &&
      approvePlanText.includes("agent_accs_profile_pkey") &&
      !approvePlanText.includes("agent_accs_profile_status_idx") &&
      !approvePlanText.includes("Seq Scan"),
    `approve wrote a replaced hash or left the primary key: ${JSON.stringify({
      replaced: replacedDraft.rows[0],
      approved: approvedReplacement.rows[0],
      plan: approvePlanText,
    })}`,
  );

  console.log(
    `status ok (${sectionCount} sections, ${typeScriptBlocks.length} TypeScript blocks, GraphQL ${queryNames.length} queries / ${mutationNames.length} mutations, ${tableCount} tables, ${indexCount} indexes, ${rejectionChecks} rejection checks)`,
  );

} finally {
  await database.close();
}
