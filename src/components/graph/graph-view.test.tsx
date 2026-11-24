import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { json, mockApi, problem, renderWithQuery, WS, type Handler } from "@/test/api-mock";
import { GraphView } from "./graph-view";

const CID = "33333333-3333-4333-8333-333333333333";
const G = `/v1/workspaces/:ws/collections/${CID}/graph`;
const ent = (id: string, name: string, type = "person", mention_count = 4) => ({ id, name, type, mention_count, description: `${name} is described here`, aliases: [] });
const ADA = ent("a", "Ada Lovelace");
const BABBAGE = ent("b", "Charles Babbage");
const ENGINE = ent("e", "Analytical Engine", "machine", 9);

const summary = (over: Record<string, unknown> = {}) => ({
  config: { enabled: true }, state: {}, entities: 3, relations: 2, communities: 1, top_entities: [ADA, BABBAGE, ENGINE], ...over,
});

const detailOf = (e: ReturnType<typeof ent>) => ({
  ...e,
  relations: [
    { id: "r1", source: e.name, source_id: e.id, predicate: "worked_with", target: "Mary Somerville", target_id: "m", description: "", weight: 2 },
  ],
  mentions: [{ chunk_id: "k1", document_id: "d1", title: "history.pdf", page: 4, excerpt: `${e.name} wrote the first program` }],
});

function routes(over: Record<string, Handler> = {}) {
  return {
    [`GET ${G}`]: () => summary(),
    [`GET ${G}/entities`]: () => [ADA, BABBAGE, ENGINE],
    [`GET ${G}/entities/a`]: () => detailOf(ADA),
    ...over,
  };
}

const view = () => renderWithQuery(<GraphView workspaceId={WS} collectionId={CID} />);
/** A node in the picture (the entity list beside it has buttons with the same names). */
const nodeNamed = async (name: RegExp | string) => within(await screen.findByRole("group", { name: /Graph of/ })).findByRole("button", { name });

describe("GraphView", () => {
  it("says so when the project has no graph", async () => {
    mockApi(routes({ [`GET ${G}`]: () => summary({ config: { enabled: false } }) }));
    view();
    expect(await screen.findByText("No knowledge graph for this project")).toBeInTheDocument();
  });

  it("says when the graph is empty, being built or failed", async () => {
    mockApi(routes({ [`GET ${G}`]: () => summary({ entities: 0, top_entities: [], state: { status: "building" } }) }));
    view();
    expect(await screen.findByText("The graph is being built")).toBeInTheDocument();
  });

  it("explains a failure to load, and can try again", async () => {
    let calls = 0;
    mockApi(routes({ [`GET ${G}`]: () => (++calls === 1 ? problem(404, "That project is gone") : summary()) }));
    view();
    expect(await screen.findByText("That project is gone")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("group", { name: "Graph of 3 entities" })).toBeInTheDocument();
  });

  it("draws the best-connected entities, each reachable by name, with the totals above", async () => {
    mockApi(routes());
    view();
    const graph = await screen.findByRole("group", { name: "Graph of 3 entities" });
    expect(screen.getByText(/3 entities · 2 relations · 1 communities/)).toBeInTheDocument();
    expect(within(graph).getByRole("button", { name: "Ada Lovelace, person, 4 mentions" })).toBeInTheDocument();
    expect(within(graph).getByRole("button", { name: "Analytical Engine, machine, 9 mentions" })).toBeInTheDocument();
  });

  it("loads an entity's relations and passages on click, and its neighbours join the graph", async () => {
    const mock = mockApi(routes());
    view();
    const graph = await screen.findByRole("group", { name: /Graph of 3/ });
    await userEvent.click(within(graph).getByRole("button", { name: /Ada Lovelace/ }));
    const panel = screen.getByRole("complementary", { name: "Selected entity" });
    expect(await within(panel).findByText("Where it appears (1)")).toBeInTheDocument();
    expect(within(panel).getByText("Ada Lovelace wrote the first program")).toBeInTheDocument();
    expect(within(panel).getByText("history.pdf")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: /worked with.*Mary Somerville/ })).toBeInTheDocument();
    expect(await screen.findByRole("group", { name: "Graph of 4 entities" })).toBeInTheDocument(); // Mary joined
    expect(mock.called("GET", `/v1/workspaces/${WS}/collections/${CID}/graph/entities/a`)).toHaveLength(1);
  });

  it("selects with the keyboard", async () => {
    mockApi(routes());
    view();
    const node = await nodeNamed(/Ada Lovelace/);
    node.focus();
    await userEvent.keyboard("{Enter}");
    expect(node).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByText("Where it appears (1)")).toBeInTheDocument();
  });

  it("goes to a neighbour from the relations list", async () => {
    mockApi(routes({ [`GET ${G}/entities/m`]: () => detailOf(ent("m", "Mary Somerville")) }));
    view();
    await userEvent.click(await nodeNamed(/Ada Lovelace/));
    await userEvent.click(await screen.findByRole("button", { name: /worked with.*Mary Somerville/ }));
    expect(await screen.findByRole("heading", { name: "Mary Somerville" })).toBeInTheDocument();
    expect(await screen.findByText("Mary Somerville wrote the first program")).toBeInTheDocument();
  });

  it("hides a type from the picture and brings it back", async () => {
    mockApi(routes());
    view();
    const legend = await screen.findByRole("group", { name: "Entity types" });
    await userEvent.click(within(legend).getByRole("button", { name: /machine/ }));
    expect(screen.queryByRole("button", { name: /Analytical Engine, machine/ })).toBeNull();
    expect(await nodeNamed(/Ada Lovelace/)).toBeInTheDocument();
    await userEvent.click(within(legend).getByRole("button", { name: /machine/ }));
    expect(screen.getByRole("button", { name: /Analytical Engine, machine/ })).toBeInTheDocument();
  });

  it("finds an entity by name and adds it to the picture", async () => {
    const mock = mockApi(routes({
      [`GET ${G}/entities`]: (call) => (call.query.get("q") === "zuse" ? [ent("z", "Konrad Zuse")] : [ADA, BABBAGE, ENGINE]),
      [`GET ${G}/entities/z`]: () => detailOf(ent("z", "Konrad Zuse")),
    }));
    view();
    await screen.findByRole("group", { name: "Graph of 3 entities" });
    await userEvent.type(screen.getByRole("textbox", { name: "Find an entity" }), "zuse{Enter}");
    const list = screen.getByRole("complementary", { name: "Entities" });
    await userEvent.click(await within(list).findByRole("button", { name: /Konrad Zuse/ }));
    expect(await screen.findByRole("group", { name: /Graph of 5 entities/ })).toBeInTheDocument(); // Zuse and Mary Somerville joined
    expect(await screen.findByRole("heading", { name: "Konrad Zuse" })).toBeInTheDocument();
    expect(mock.called("GET", `/v1/workspaces/${WS}/collections/${CID}/graph/entities/z`)).toHaveLength(1);
  });

  it("shows when nothing matches a search", async () => {
    mockApi(routes({ [`GET ${G}/entities`]: () => [] }));
    view();
    await screen.findByRole("group", { name: /Graph of/ });
    await userEvent.type(screen.getByRole("textbox", { name: "Find an entity" }), "zzz{Enter}");
    expect(await screen.findByText("No entity matches “zzz”.")).toBeInTheDocument();
  });

  it("zooms and resets", async () => {
    mockApi(routes());
    view();
    await screen.findByRole("group", { name: /Graph of/ });
    const scale = () => screen.getByTestId("viewport").getAttribute("transform");
    expect(scale()).toBe("translate(0 0) scale(1)");
    await userEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(scale()).toBe("translate(0 0) scale(1.25)");
    await userEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    await userEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(scale()).toBe("translate(0 0) scale(0.8)");
    await userEvent.click(screen.getByRole("button", { name: "Reset the view" }));
    expect(scale()).toBe("translate(0 0) scale(1)");
  });

  it("reports an entity that could not be loaded without losing the graph", async () => {
    mockApi(routes({ [`GET ${G}/entities/a`]: () => problem(404, "That entity is gone") }));
    view();
    await userEvent.click(await nodeNamed(/Ada Lovelace/));
    const panel = screen.getByRole("complementary", { name: "Selected entity" });
    expect(await within(panel).findByRole("alert")).toHaveTextContent("That entity is gone");
    expect(screen.getByRole("group", { name: "Graph of 3 entities" })).toBeInTheDocument();
  });
});
