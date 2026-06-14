import { execSync } from "node:child_process";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const UP = path.join(ROOT, "upstream");
const HERE = import.meta.dirname;
// machine-specific, exactly like the perf harness's strix compose contexts
const NODE_CHECKOUT = "/Users/bridger/Developer/matrix-server-node";

export interface ComplianceServer {
	name: string;
	image: string; // the COMPLEMENT_BASE_IMAGE tag go test will use
	ensureImage: () => void; // pull or build; throws on failure
	slow?: boolean; // true for Rust builds (long first build)
	// Per-server go-test knobs so each server is tested the way its own project's
	// CI tests it (the conduwuit family runs with -tags=conduwuit_blacklist + a
	// skip-list of tests they intentionally don't implement).
	tags?: string;
	skip?: string;
}

// conduwuit-family skip-lists, copied from each project's own bin/complement.
const CONDUWUIT_TAG = "conduwuit_blacklist";
const CONTINUWUITY_SKIP = [
	"TestPartialStateJoin.*",
	"TestRoomDeleteAlias/Parallel/Regular_users_can_add_and_delete_aliases_when_m.*",
	"TestRoomDeleteAlias/Parallel/Can_delete_canonical_alias",
	"TestUnbanViaInvite.*",
	"TestRoomState/Parallel/GET_/publicRooms_lists.*",
	"TestRoomDeleteAlias/Parallel/Users_with_sufficient_power-level_can_delete_other.*",
].join("|");
const TUWUNEL_SKIP = [
	"TestToDeviceMessagesOverFederation/stopped_server",
	"TestToDeviceMessagesOverFederation/interrupted_connectivity",
	"TestRoomCreate/Parallel/POST_/createRoom_makes_a_room_with_a_topic_and_writes_rich_topic_representation",
	"TestRoomCreate/Parallel/POST_/createRoom_makes_a_room_with_a_topic_via_initial_state_overwritten_by_topic",
	"TestLogin/parallel/POST_/",
	"TestUnbanViaInvite",
	"TestRoomState/Parallel/GET_/publicRooms_lists_newly-created_room",
	"TestThreadReceiptsInSyncMSC4102",
].join("|");

function run(cmd: string) {
	console.log(`$ ${cmd}`);
	execSync(cmd, { stdio: "inherit", timeout: 3_600_000 });
}

function pullImage(name: string, image: string): ComplianceServer {
	return {
		name,
		image,
		ensureImage() {
			run(`docker pull ${image}`);
		},
	};
}

function buildImage(
	name: string,
	opts: {
		image: string;
		context: string;
		dockerfile: string; // path to -f (absolute, or relative to cwd)
		buildArgs?: Record<string, string>;
		preBuild?: () => void;
		slow?: boolean;
		tags?: string;
		skip?: string;
	},
): ComplianceServer {
	return {
		name,
		image: opts.image,
		slow: opts.slow,
		tags: opts.tags,
		skip: opts.skip,
		ensureImage() {
			opts.preBuild?.();
			const args = Object.entries(opts.buildArgs ?? {})
				.map(([k, v]) => `--build-arg ${k}=${v}`)
				.join(" ");
			run(
				`docker build -t ${opts.image} ${args} -f ${opts.dockerfile} ${opts.context}`,
			);
		},
	};
}

export const SERVERS: ComplianceServer[] = [
	// --- quick: pull a published image ---
	pullImage("synapse", "ghcr.io/element-hq/synapse/complement-synapse:latest"),

	// --- build from the local strix dev checkout ---
	buildImage("strix", {
		image: "complement-strix",
		context: NODE_CHECKOUT,
		dockerfile: path.join(NODE_CHECKOUT, "Dockerfile.complement"),
		preBuild() {
			try {
				const branch = execSync(
					`git -C ${NODE_CHECKOUT} rev-parse --abbrev-ref HEAD`,
				)
					.toString()
					.trim();
				if (branch !== "complement-compliance") {
					console.warn(
						`WARN: strix is on '${branch}', expected 'complement-compliance' (the ~98%-passing branch).`,
					);
				}
			} catch {
				console.warn("WARN: could not determine strix branch.");
			}
		},
	}),

	// --- build (Go, moderate) ---
	buildImage("dendrite", {
		image: "complement-dendrite",
		context: path.join(UP, "dendrite"),
		dockerfile: path.join(
			UP,
			"dendrite",
			"build/scripts/Complement.Dockerfile",
		),
	}),

	// --- slow Rust builds ---
	buildImage("conduit", {
		image: "complement-conduit:dev",
		context: path.join(UP, "conduit"),
		dockerfile: path.join(UP, "conduit", "complement/Dockerfile"),
		slow: true,
	}),
	// continuwuity's own docker/complement.Dockerfile COPYs a pre-built
	// target/debug/conduwuit; our Dockerfile prepends a build stage so it's
	// self-contained. Build context is the continuwuity tree.
	buildImage("continuwuity", {
		image: "continuwuity:complement",
		context: path.join(UP, "continuwuity"),
		dockerfile: path.join(
			HERE,
			"dockerfiles/continuwuity.complement.Dockerfile",
		),
		slow: true,
		tags: CONDUWUIT_TAG,
		skip: CONTINUWUITY_SKIP,
	}),
	// tuwunel upstream uses nix + BuildKit named contexts; our Dockerfile is a
	// clean self-contained replacement using the config lifted from upstream.
	buildImage("tuwunel", {
		image: "complement-tuwunel",
		context: path.join(UP, "tuwunel"),
		dockerfile: path.join(HERE, "dockerfiles/tuwunel.complement.Dockerfile"),
		slow: true,
		tags: CONDUWUIT_TAG,
		skip: TUWUNEL_SKIP,
	}),
];
