import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { tokenStore } from "@/lib/api";
import { AuthProvider } from "@/lib/auth";
import { json, mockApi, newQueryClient, problem, user } from "@/test/api-mock";
import { LoginForm } from "./login-form";
import { PasswordInput } from "./password-input";
import { RedirectIfSignedIn } from "./redirect-if-signed-in";
import { RegisterForm } from "./register-form";

const replace = vi.fn();
let search = "";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => "/login",
  useSearchParams: () => new URLSearchParams(search),
}));

const TOKEN = { access_token: "tok", token_type: "bearer", expires_in: 3600 };

function renderForm(ui: React.ReactElement) {
  return render(
    <QueryClientProvider client={newQueryClient()}>
      <AuthProvider>{ui}</AuthProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  replace.mockClear();
  tokenStore.clear();
  search = "";
});

describe("PasswordInput", () => {
  it("hides the password until asked, and the toggle says which state it is in", async () => {
    render(<PasswordInput aria-label="Password" defaultValue="secret" />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    await userEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("LoginForm", () => {
  it("checks the fields before asking the engine", async () => {
    const api = mockApi({});
    renderForm(<LoginForm />);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Enter your email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(api.calls).toHaveLength(0);
    await userEvent.type(screen.getByLabelText("Email"), "nope");
    await userEvent.type(screen.getByLabelText("Password"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText(/valid email address/)).toBeInTheDocument();
  });

  it("signs in and goes to the workspaces", async () => {
    mockApi({ "POST /v1/auth/login": () => TOKEN, "GET /v1/auth/me": () => user() });
    renderForm(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), " ada@example.com ");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-9");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/w"));
    expect(tokenStore.get()).toBe("tok");
  });

  it("returns to the page that sent you here", async () => {
    search = "next=" + encodeURIComponent("/w/abc/projects?tab=teams");
    mockApi({ "POST /v1/auth/login": () => TOKEN, "GET /v1/auth/me": () => user() });
    renderForm(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "pw");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/w/abc/projects?tab=teams"));
  });

  it("never follows a next address that leaves the site", async () => {
    search = "next=" + encodeURIComponent("https://evil.example/steal");
    mockApi({ "POST /v1/auth/login": () => TOKEN, "GET /v1/auth/me": () => user() });
    renderForm(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "pw");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/w"));
  });

  it("says plainly when the email and password do not match", async () => {
    mockApi({ "POST /v1/auth/login": () => problem(401, "Invalid email or password") });
    renderForm(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That email and password don't match");
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled(); // can try again
  });

  it("explains an unreachable engine instead of failing silently", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    renderForm(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "pw");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Can't reach the engine/);
  });

  it("links to registration, keeping the destination", () => {
    search = "next=" + encodeURIComponent("/w/abc");
    renderForm(<LoginForm />);
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/register?next=%2Fw%2Fabc");
  });
});

describe("RegisterForm", () => {
  it("requires the engine's minimum password length and shows how strong it is", async () => {
    renderForm(<RegisterForm />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "short");
    expect(screen.getByText("Too short")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Use at least 8 characters.")).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Password"));
    await userEvent.type(screen.getByLabelText("Password"), "Correct-horse-9!");
    expect(screen.getByText("Strong")).toBeInTheDocument();
  });

  it("creates the account, signs in and continues", async () => {
    const api = mockApi({
      "POST /v1/auth/register": () => json(user(), 201),
      "POST /v1/auth/login": () => TOKEN,
      "GET /v1/auth/me": () => user(),
    });
    renderForm(<RegisterForm />);
    await userEvent.type(screen.getByLabelText(/Your name/), "Ada Lovelace");
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-9");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/w"));
    expect(api.called("POST", "/v1/auth/register")[0]!.body).toEqual({
      email: "ada@example.com", password: "correct-horse-9", display_name: "Ada Lovelace",
    });
  });

  it("puts a duplicate email on the email field", async () => {
    mockApi({ "POST /v1/auth/register": () => problem(409, "Email already registered") });
    renderForm(<RegisterForm />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-9");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText(/already exists/)).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
  });

  it("puts the engine's validation messages on the matching fields", async () => {
    mockApi({
      "POST /v1/auth/register": () =>
        problem(422, "invalid", { errors: [{ loc: ["body", "email"], msg: "must be a valid email address", type: "x" }] }),
    });
    renderForm(<RegisterForm />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct-horse-9");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("must be a valid email address")).toBeInTheDocument();
  });
});

describe("RedirectIfSignedIn", () => {
  it("shows the form to a visitor who is signed out", async () => {
    mockApi({});
    renderForm(
      <RedirectIfSignedIn>
        <p>the form</p>
      </RedirectIfSignedIn>,
    );
    expect(await screen.findByText("the form")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("sends someone who is already signed in on to the app", async () => {
    tokenStore.set("saved", 3600);
    mockApi({ "GET /v1/auth/me": () => user() });
    renderForm(
      <RedirectIfSignedIn>
        <p>the form</p>
      </RedirectIfSignedIn>,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/w"));
    expect(screen.queryByText("the form")).toBeNull();
  });

  it("holds the form back while it checks the saved session", () => {
    tokenStore.set("saved", 3600);
    mockApi({ "GET /v1/auth/me": () => new Promise<Response>(() => {}) as never });
    renderForm(
      <RedirectIfSignedIn>
        <p>the form</p>
      </RedirectIfSignedIn>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Checking your session");
    expect(screen.queryByText("the form")).toBeNull();
  });
});
