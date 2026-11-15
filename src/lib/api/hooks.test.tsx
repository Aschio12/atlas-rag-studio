import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { collection, doc, job, json, mockApi, problem, queryWrapper, WS } from "@/test/api-mock";
import {
  documentsBusy,
  jobsBusy,
  keys,
  useAddUrl,
  useCollections,
  useCreateCollection,
  useCreateWorkspace,
  useDeleteDocument,
  useDocuments,
  useJobs,
  useRuns,
  useTeams,
  useUploadDocument,
  uploadForm,
  useWorkspaces,
} from "./hooks";
import type { DocumentItem, Job } from "./types";

const CID = "33333333-3333-4333-8333-333333333333";

describe("busy checks", () => {
  it("documents are busy while pending or processing", () => {
    const d = (status: string) => ({ status }) as DocumentItem;
    expect(documentsBusy(undefined)).toBe(false);
    expect(documentsBusy([d("ready"), d("failed")])).toBe(false);
    expect(documentsBusy([d("ready"), d("processing")])).toBe(true);
    expect(documentsBusy([d("pending")])).toBe(true);
  });
  it("jobs are busy until done or failed", () => {
    const j = (state: string) => ({ state }) as Job;
    expect(jobsBusy([j("done"), j("failed")])).toBe(false);
    expect(jobsBusy([j("embedding")])).toBe(true);
    expect(jobsBusy([j("queued")])).toBe(true);
  });
});

describe("queries", () => {
  it("lists workspaces", async () => {
    mockApi({ "GET /v1/workspaces": () => ({ items: [{ id: WS, name: "Acme" }], total: 1 }) });
    const { Wrapper } = queryWrapper();
    const { result } = renderHook(() => useWorkspaces(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([{ id: WS, name: "Acme" }]);
  });

  it("turns a failure into an ApiError the UI can describe", async () => {
    mockApi({ "GET /v1/workspaces": () => problem(500, "boom") });
    const { Wrapper } = queryWrapper();
    const { result } = renderHook(() => useWorkspaces(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ status: 500, requestId: "req-test" });
  });

  it("asks for a project's documents and keeps polling while one is processing", async () => {
    let calls = 0;
    mockApi({
      "GET /v1/workspaces/:ws/collections/:cid/documents": () => {
        calls += 1;
        return { items: [doc({ status: calls === 1 ? "processing" : "ready" })], total: 1 };
      },
    });
    const { Wrapper } = queryWrapper();
    const { result } = renderHook(() => useDocuments(WS, CID), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data?.[0]?.status).toBe("processing"));
    await waitFor(() => expect(result.current.data?.[0]?.status).toBe("ready"), { timeout: 5000 });
    expect(calls).toBe(2);
  });

  it("lists projects, jobs, runs and teams from their own routes", async () => {
    const api = mockApi({
      "GET /v1/workspaces/:ws/collections": () => ({ items: [collection()], total: 1 }),
      "GET /v1/workspaces/:ws/jobs": () => ({ items: [job()], total: 1 }),
      "GET /v1/workspaces/:ws/runs": () => ({ items: [], total: 0 }),
      "GET /v1/workspaces/:ws/teams": () => [],
    });
    const { Wrapper } = queryWrapper();
    const projects = renderHook(() => useCollections(WS), { wrapper: Wrapper });
    const jobs = renderHook(() => useJobs(WS), { wrapper: Wrapper });
    const runs = renderHook(() => useRuns(WS, { kind: "agent" }), { wrapper: Wrapper });
    const teams = renderHook(() => useTeams(WS), { wrapper: Wrapper });
    await waitFor(() => expect([projects, jobs, runs, teams].every((h) => h.result.current.isSuccess)).toBe(true));
    expect(projects.result.current.data?.[0]?.name).toBe("Handbook");
    expect(jobs.result.current.data).toHaveLength(1);
    expect(api.called("GET", `/v1/workspaces/${WS}/runs`)[0]!.query.get("kind")).toBe("agent");
  });
});

describe("mutations", () => {
  it("creating a workspace refreshes the workspace list", async () => {
    const api = mockApi({
      "GET /v1/workspaces": () => ({ items: [], total: 0 }),
      "POST /v1/workspaces": (call) => json({ id: WS, name: (call.body as { name: string }).name }, 201),
    });
    const { Wrapper } = queryWrapper();
    const list = renderHook(() => useWorkspaces(), { wrapper: Wrapper });
    const create = renderHook(() => useCreateWorkspace(), { wrapper: Wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    await act(async () => {
      await create.result.current.mutateAsync("Acme");
    });
    await waitFor(() => expect(api.called("GET", "/v1/workspaces")).toHaveLength(2));
    expect(api.called("POST", "/v1/workspaces")[0]!.body).toEqual({ name: "Acme" });
  });

  it("creating a project sends its settings and refreshes the project list", async () => {
    const api = mockApi({
      "GET /v1/workspaces/:ws/collections": () => ({ items: [], total: 0 }),
      "POST /v1/workspaces/:ws/collections": () => json(collection(), 201),
    });
    const { Wrapper } = queryWrapper();
    const list = renderHook(() => useCollections(WS), { wrapper: Wrapper });
    const create = renderHook(() => useCreateCollection(WS), { wrapper: Wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    await act(async () => {
      await create.result.current.mutateAsync({ name: "Handbook", chunking_strategy: "recursive" });
    });
    expect(api.called("POST", `/v1/workspaces/${WS}/collections`)[0]!.body).toMatchObject({ name: "Handbook", chunking_strategy: "recursive" });
    await waitFor(() => expect(api.called("GET", `/v1/workspaces/${WS}/collections`)).toHaveLength(2));
  });

  it("uploads a file to the project's documents route", async () => {
    const api = mockApi({ "POST /v1/workspaces/:ws/collections/:cid/documents": () => json(doc(), 201) });
    const { Wrapper } = queryWrapper();
    const upload = renderHook(() => useUploadDocument(WS, CID), { wrapper: Wrapper });
    await act(async () => {
      await upload.result.current.mutateAsync(new File(["# Refunds"], "refunds.md", { type: "text/markdown" }));
    });
    expect(api.called("POST", `/v1/workspaces/${WS}/collections/${CID}/documents`)).toHaveLength(1);
  });

  it("builds the multipart body with the file in the field the engine reads", () => {
    // (jsdom's FormData cannot travel through Node's Request, so the body is checked on its own.)
    const file = new File(["# Refunds"], "refunds.md", { type: "text/markdown" });
    const form = uploadForm(file);
    expect([...form.keys()]).toEqual(["file"]);
    expect((form.get("file") as File).name).toBe("refunds.md");
  });

  it("after a document changes, the documents, the file counts and the jobs are each refreshed once", async () => {
    const api = mockApi({
      "GET /v1/workspaces/:ws/collections/:cid/documents": () => ({ items: [doc()], total: 1 }),
      "GET /v1/workspaces/:ws/collections": () => ({ items: [collection()], total: 1 }),
      "GET /v1/workspaces/:ws/jobs": () => ({ items: [], total: 0 }),
      "DELETE /v1/workspaces/:ws/collections/:cid/documents/:id": () => json(null, 204),
    });
    const { Wrapper } = queryWrapper();
    const docs = renderHook(() => useDocuments(WS, CID), { wrapper: Wrapper });
    const projects = renderHook(() => useCollections(WS), { wrapper: Wrapper });
    const jobs = renderHook(() => useJobs(WS), { wrapper: Wrapper });
    const del = renderHook(() => useDeleteDocument(WS, CID), { wrapper: Wrapper });
    await waitFor(() => expect([docs, projects, jobs].every((h) => h.result.current.isSuccess)).toBe(true));
    await act(async () => {
      await del.result.current.mutateAsync("doc-1");
    });
    await waitFor(() => {
      expect(api.called("GET", `/v1/workspaces/${WS}/collections/${CID}/documents`)).toHaveLength(2);
      expect(api.called("GET", `/v1/workspaces/${WS}/collections`)).toHaveLength(2);
      expect(api.called("GET", `/v1/workspaces/${WS}/jobs`)).toHaveLength(2);
    });
  });

  it("adds a web page by its address", async () => {
    const api = mockApi({ "POST /v1/workspaces/:ws/collections/:cid/documents/url": () => json(doc(), 201) });
    const { Wrapper } = queryWrapper();
    const add = renderHook(() => useAddUrl(WS, CID), { wrapper: Wrapper });
    await act(async () => {
      await add.result.current.mutateAsync("https://example.com/policy");
    });
    expect(api.calls[0]!.body).toEqual({ url: "https://example.com/policy" });
  });

  it("surfaces the engine's reason when a mutation fails", async () => {
    mockApi({ "POST /v1/workspaces": () => problem(409, "A workspace with that name exists") });
    const { Wrapper } = queryWrapper();
    const create = renderHook(() => useCreateWorkspace(), { wrapper: Wrapper });
    await act(async () => {
      await create.result.current.mutateAsync("Acme").catch(() => {});
    });
    await waitFor(() => expect(create.result.current.error).toMatchObject({ status: 409, message: "A workspace with that name exists" }));
  });
});

describe("keys", () => {
  it("nest under the workspace so one invalidation can clear a whole workspace", () => {
    expect(keys.documents("w", "c").slice(0, 3)).toEqual(keys.collections("w").slice(0, 3));
    expect(keys.jobs("w")[0]).toBe("workspaces");
  });
});
