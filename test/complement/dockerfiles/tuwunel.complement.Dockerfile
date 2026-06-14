# syntax=docker/dockerfile:1
# Self-contained Complement image for tuwunel (a conduwuit fork).
#
# Upstream's docker/Dockerfile.complement is nix/CI-coupled: it uses BuildKit
# named contexts (`FROM input`, `FROM source`) and docker/complement.sh, which
# assume images produced elsewhere by their nix pipeline. This file is a clean
# replacement: build tuwunel from source, generate a self-signed cert (the
# config sets allow_invalid_tls_certificates = true, exactly like upstream),
# and embed the complement.toml lifted verbatim from upstream Dockerfile.complement.
#
# Build context = upstream/tuwunel.

FROM rust:1.91-slim-bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
	build-essential clang cmake pkg-config libssl-dev liburing-dev git ca-certificates \
	&& rm -rf /var/lib/apt/lists/*
WORKDIR /build
COPY . .
# direct_tls feature is REQUIRED: the config serves federation over TLS directly
# (dual_protocol = true); without it tuwunel aborts on the 'tls' directive.
RUN cargo build -p tuwunel --features direct_tls && cp target/debug/tuwunel /tuwunel

FROM debian:bookworm-slim
EXPOSE 8008 8448
RUN apt-get update && apt-get install -y --no-install-recommends \
	ca-certificates openssl liburing2 \
	&& rm -rf /var/lib/apt/lists/*
RUN mkdir -p /complement /database
COPY --from=build /tuwunel /usr/local/bin/tuwunel

# Self-signed cert with SANs for hs1..hs4 (config allows invalid TLS, so a
# single static cert works for every SERVER_NAME the tests assign).
COPY <<'EOF' /complement/v3.ext
basicConstraints = CA:FALSE
keyUsage = digitalSignature, nonRepudiation, keyEncipherment, dataEncipherment
subjectAltName = @alt_names
[alt_names]
DNS.0 = *.docker.internal
DNS.1 = hs1
DNS.2 = hs2
DNS.3 = hs3
DNS.4 = hs4
IP.1 = 127.0.0.1
EOF
RUN openssl genrsa -out /complement/private_key.pem 2048 \
	&& openssl req -new -sha256 -key /complement/private_key.pem \
		-subj "/C=US/ST=CA/O=MyOrg, Inc./CN=hs1" \
		-addext "subjectAltName=DNS:*.docker.internal,DNS:hs1,DNS:hs2,DNS:hs3,DNS:hs4,IP:127.0.0.1" \
		-out /complement/signing_request.csr \
	&& openssl x509 -req -extfile /complement/v3.ext -in /complement/signing_request.csr \
		-key /complement/private_key.pem -out /complement/certificate.crt -days 3650 -sha256

COPY <<'EOF' /complement/complement.toml
[global]
address = "0.0.0.0"
admin_room_notices = false
allow_device_name_federation = true
allow_guest_registration = true
allow_invalid_tls_certificates = true
allow_legacy_media = true
allow_public_room_directory_over_federation = true
allow_public_room_directory_without_auth = true
allow_registration = true
create_admin_room = false
database_path = "/database"
dns_attempts = 20
dns_timeout = 60
error_on_unknown_config_opts = true
federation_idle_timeout = 300
ip_range_denylist = []
log = "warn"
log_colors = false
log_guest_registrations = false
media_compat_file_link = false
media_startup_check = true
port = [8008, 8448]
prune_missing_media = true
query_trusted_key_servers_first = false
query_trusted_key_servers_first_on_join = false
request_conn_timeout = 60
request_timeout = 120
sender_idle_timeout = 300
sender_retry_backoff_limit = 300
sender_timeout = 300
startup_netburst = true
startup_netburst_keep = -1
trusted_servers = []
url_preview_domain_contains_allowlist = ["*"]
url_preview_domain_explicit_denylist = ["*"]
well_known_conn_timeout = 60
well_known_timeout = 60
yes_i_am_very_very_sure_i_want_an_open_registration_server_prone_to_abuse = true

[global.tls]
certs = "/complement/certificate.crt"
dual_protocol = true
key = "/complement/private_key.pem"
EOF

ENV TUWUNEL_CONFIG="/complement/complement.toml"
# The -O value must stay quoted INSIDE the TOML it produces, so escape the quotes
# (plain "$SERVER_NAME" gets stripped by the shell -> `server_name=hs1` -> TOML error).
ENTRYPOINT tuwunel -Oserver_name=\"$SERVER_NAME\"
