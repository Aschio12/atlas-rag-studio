import type { components } from "./schema";

type S = components["schemas"];

// The engine's OpenAPI names two models "RunBrief" and two "SourceOut"; the generator keeps them
// apart with a module prefix. These aliases are the names the UI uses.
export type User = S["UserOut"];
export type Workspace = S["WorkspaceOut"];
export type Collection = S["CollectionOut"];
export type CollectionCreate = S["CollectionCreate"];
/** What a caller supplies: the engine fills in every setting that is left out. */
export type NewCollection = Partial<CollectionCreate> & { name: string };
export type DocumentItem = S["DocumentOut"];
export type Job = S["JobOut"];
export type RunBrief = S["app__api__agents__RunBrief"];
export type TeamBrief = S["TeamBrief"];
export type TeamOut = S["TeamOut"];
export type EvalRunBrief = S["app__api__eval__RunBrief"];
export type Source = S["app__api__sources__SourceOut"];
export type DocumentParsed = S["ParsedOut"];
export type Chunk = S["ChunkOut"];
export type Conversation = S["ConversationOut"];
export type ConversationDetail = S["ConversationDetail"];
export type ChatMessage = S["MessageOut"];
export type RunDetail = S["app__api__agents__RunOut"];
export type RunStep = S["StepOut"];
export type SearchRequest = S["SearchRequest"];
export type SearchResult = S["SearchOut"];
export type GoldenSet = S["SetBrief"];
export type EntityBrief = S["EntityOut"];
export type EntityDetail = S["EntityDetail"];
export type GraphSummary = S["GraphSummary"];
export type Agent = S["AgentOut"];
export type AgentBody = S["AgentBody"];
export type AgentOptionsInfo = S["AgentOptionsOut"];
export type Automation = S["AutomationOut"];
export type AutomationBody = S["AutomationBody"];
export type AutomationRun = S["AutomationRunOut"];
export type MemoryFact = S["FactOut"];
export type WorkspaceSource = S["WorkspaceSourceOut"];
export type SourceCreate = S["WebSourceCreate"] | S["GithubSourceCreate"];
export type WorkspaceUsage = S["UsageOut"];
export type JobList = S["JobList"];
export type ApiKey = S["KeyOut"];
export type NewApiKey = S["KeyCreated"];
export type WidgetSite = S["SiteOut"];
export type WidgetSiteBody = S["SiteBody"];
