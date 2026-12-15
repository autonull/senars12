# @senars/io — public API

## `.`

- `AuthManager`

- `bindAgentToConnection`

- `createAgentDispatch`

- `createAuthMiddleware`

- `createCommandInterceptor`

- `createConnectionConfigsFromEnv`

- `createErrorBoundary`

- `createRateLimiter`

- `createSessionBinder`

- `originExtractor`

- `resolveSessionKey`

- `createAuthCommands`

- `connectionCommands`

- `CommandRegistry`

- `ConnectionManager`

- `BaseConnection`

- `CLIConnection`

- `QUIT_SENTINEL`

- `HTTPConnection`

- `IRCConnection`

- `MCPConnection`

- `resolveReplyTarget`

- `WSConnection`

- `MessageRouter`

- `parseHttpBody`

- `setCORSHeaders`

- `startHttpServer`

- `startWSServer`

- `broadcastToSubscribers`

- `cleanupWSClient`

- `createWSClient`

- `sendHeartbeat`

- `sendWSMessage`

- `subscribeToEvents`

- `unsubscribeFromEvents`

## `./auth`

- `AuthManagerConfig`

- `AuthManager`

## `./bridge/ChatStreamHandler`

- `aggregateChatResponse`

## `./bridge/ConfigFromEnv`

- `TransportEnvOverrides`

- `createConnectionConfigsFromEnv`

## `./bridge/ConnectionBinder`

- `createAgentDispatch`

- `bindAgentToConnection` — The single message path: auth, `/`-commands, session binding, and agent

- `originExtractor`

## `./bridge/MiddlewarePipeline`

- `createAuthMiddleware`

- `CommandInterceptorOptions`

- `createCommandInterceptor`

- `createSessionBinder`

- `createRateLimiter` — Sliding one-second window, at most `maxPerWindow` messages across the transport.

- `createErrorBoundary`

## `./bridge`

- `createConnectionConfigsFromEnv`

- `bindAgentToConnection`

- `createAgentDispatch`

- `originExtractor`

- `resolveSessionKey`

- `createAuthMiddleware`

- `createCommandInterceptor`

- `createErrorBoundary`

- `createRateLimiter`

- `createSessionBinder`

- `aggregateChatResponse`

## `./bridge/types`

- `AgentEventSource` — Structural event source satisfied by Agent (bridge must not import the agent it bridges).

- `ChatStreamAgent` — Structural chat source satisfied by Agent (used by ChatStreamHandler).

- `BridgeDelta`

- `BridgeEvent`

## `./commands/auth`

- `createAuthCommands` — D19 (TODO17b): /auth actually binds the sender via the AuthManager —

## `./commands/connection`

- `connectionCommands`

## `./commands/registry`

- `CommandRegistry`

## `./commands/remote`

- `registerRemoteCommands` — Register the remote connection + auth commands into a registry.

## `./connection-manager`

- `ConnectionManager`

## `./connections/base`

_Re-export barrel._

## `./connections/cli`

- `CLICommand`

- `CLIConnection`

## `./connections/http`

- `HTTPConnection`

## `./connections/irc`

- `IRCConnectionConfig`

- `IRCConnection`

## `./connections/mcp`

- `MCPToolResult`

- `MCPToolInfo`

- `MCPConnection`

## `./connections/reply-target`

- `resolveReplyTarget`

## `./connections/ws`

- `WSConnection`

## `./router`

- `MessageContext`

- `MessageMiddleware`

- `MessageDispatch` — The one dispatch context: the pair every stage receives and the chain threads.

- `ctxAsRecord` — `MessageContext` is declared `readonly` for consumer safety but is a

- `resolveSessionKey` — Session identity for a message — the origin channel, the one keying rule.

- `MessageRouter`

## `./types`

_Re-export barrel._

## `./utils/http`

- `ServerStartupOptions`

- `parseHttpBody` — A request body as text, truncated at `maxBytes` and marked when cut.

- `setCORSHeaders`

- `startHttpServer`

- `startWSServer`

## `./utils/websocket`

- `WSClient`

- `WSClientOptions`

- `createWSClient`

- `cleanupWSClient`

- `sendHeartbeat`

- `sendWSMessage`

- `subscribeToEvents`

- `unsubscribeFromEvents`

- `broadcastToSubscribers`
