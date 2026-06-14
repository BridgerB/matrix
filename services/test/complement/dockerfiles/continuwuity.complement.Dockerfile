# syntax=docker/dockerfile:1
# Self-contained Complement image for continuwuity (a conduwuit fork).
#
# Upstream's docker/complement.Dockerfile only COPYs a pre-built
# target/debug/conduwuit, assuming you cargo-built it first. This file prepends
# a build stage so the image is fully self-contained (no local cargo needed),
# then reuses upstream's own complement entrypoint + config for the runtime.
#
# Build context = upstream/continuwuity.

FROM rust:1.90-slim-bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
	build-essential clang cmake pkg-config libssl-dev liburing-dev git ca-certificates \
	&& rm -rf /var/lib/apt/lists/*
WORKDIR /build
COPY . .
# debug build (faster than release; fine for the test suite).
# direct_tls feature is REQUIRED: the complement config serves federation over
# TLS directly, and without this feature conduwuit aborts with
# "conduwuit was not built with direct TLS support".
RUN cargo build -p conduwuit --features direct_tls && cp target/debug/conduwuit /conduwuit

FROM ubuntu:latest
EXPOSE 8008 8448
RUN apt-get update && apt-get install -y --no-install-recommends \
	ca-certificates liburing2 openssl \
	&& rm -rf /var/lib/apt/lists/*
RUN mkdir -p /etc/continuwuity /var/lib/continuwuity /usr/local/bin/
COPY complement/complement-entrypoint.sh /usr/local/bin/complement-entrypoint.sh
COPY complement/complement.config.toml /etc/continuwuity/config.toml
COPY --from=build /conduwuit /usr/local/bin/conduwuit
RUN chmod +x /usr/local/bin/conduwuit /usr/local/bin/complement-entrypoint.sh
ENTRYPOINT ["/usr/local/bin/complement-entrypoint.sh"]
