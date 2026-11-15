import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Avatar, hash, initials } from "./avatar";
import { Badge } from "./badge";
import { Button } from "./button";
import { Card, CardTitle } from "./card";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTrigger } from "./dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./dropdown-menu";
import { Field } from "./field";
import { Input, Select, Textarea } from "./input";
import { LoadingRegion, Skeleton } from "./skeleton";
import { EmptyState, ErrorState, PageHeader } from "./states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

describe("Button", () => {
  it("is a button that does not submit forms unless asked", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("type", "button");
  });

  it("calls onClick, and not when disabled", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<Button onClick={onClick}>Go</Button>);
    await user.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledOnce();
    rerender(
      <Button onClick={onClick} disabled>
        Go
      </Button>,
    );
    await user.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("when loading is disabled, busy and shows a spinner", () => {
    render(<Button loading>Saving</Button>);
    const button = screen.getByRole("button", { name: "Saving" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector("svg")).not.toBeNull();
  });

  it("can render a link with a button's look", () => {
    render(
      <Button asChild variant="accent">
        <a href="/new">New</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "New" });
    expect(link).toHaveAttribute("href", "/new");
    expect(link.className).toContain("bg-accent");
  });

  it("applies variants and lets a custom class win", () => {
    render(
      <Button variant="danger" size="sm" className="px-10">
        Delete
      </Button>,
    );
    const cls = screen.getByRole("button").className;
    expect(cls).toContain("text-danger");
    expect(cls).toContain("h-8");
    expect(cls).toContain("px-10");
    expect(cls).not.toContain("px-3");
  });
});

describe("Field", () => {
  it("ties the label, hint and error to the control", () => {
    render(
      <Field label="Email" hint="Work address" error="Not valid">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const described = input.getAttribute("aria-describedby")!.split(" ");
    expect(described).toHaveLength(2);
    expect(document.getElementById(described[0]!)).toHaveTextContent("Work address");
    expect(screen.getByRole("alert")).toHaveTextContent("Not valid");
  });

  it("is not marked invalid without an error", () => {
    render(
      <Field label="Name">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Name");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");
  });

  it("works with a textarea and a select", () => {
    render(
      <>
        <Field label="About">
          <Textarea />
        </Field>
        <Field label="Kind">
          <Select>
            <option>a</option>
          </Select>
        </Field>
      </>,
    );
    expect(screen.getByLabelText("About").tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText("Kind").tagName).toBe("SELECT");
  });
});

describe("Badge, Avatar and Card", () => {
  it("renders a status dot only when asked", () => {
    const { container, rerender } = render(<Badge>plain</Badge>);
    expect(container.querySelector("span span")).toBeNull();
    rerender(<Badge dot>live</Badge>);
    expect(container.querySelector("span span")).not.toBeNull();
  });

  it("makes initials from names and emails", () => {
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("grace")).toBe("G");
    expect(initials("alan.turing@example.com")).toBe("AT");
    expect(initials("@example.com")).toBe("?");
    expect(initials("  ")).toBe("?");
  });

  it("gives the same name the same colour every time", () => {
    expect(hash("Ada")).toBe(hash("Ada"));
    expect(hash("Ada")).not.toBe(hash("Bob"));
    render(<Avatar name="Ada Lovelace" />);
    expect(screen.getByRole("img", { name: "Ada Lovelace" })).toHaveTextContent("AL");
  });

  it("renders card parts", () => {
    render(
      <Card interactive>
        <CardTitle>Handbook</CardTitle>
      </Card>,
    );
    expect(screen.getByRole("heading", { name: "Handbook" })).toBeInTheDocument();
  });
});

describe("loading, empty and error states", () => {
  it("announces loading once and hides the skeletons", () => {
    render(
      <LoadingRegion label="Loading projects">
        <Skeleton className="h-4" />
        <Skeleton className="h-4" />
      </LoadingRegion>,
    );
    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(within(region).getByText("Loading projects")).toBeInTheDocument();
    expect(region.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
  });

  it("an empty state says what it is and offers the next step", () => {
    render(<EmptyState title="No projects yet" description="Create one." action={<Button>New</Button>} />);
    expect(screen.getByRole("heading", { name: "No projects yet" })).toBeInTheDocument();
    expect(screen.getByText("Create one.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New" })).toBeInTheDocument();
  });

  it("an error state is an alert, shows the detail and retries", async () => {
    const onRetry = vi.fn();
    render(<ErrorState message="No answer." detail="request abc" onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("No answer.");
    expect(screen.getByText("request abc")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("an error state without a retry has no button", () => {
    render(<ErrorState message="Gone." />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("a page header has one h1 and its actions", () => {
    render(<PageHeader title="Projects" description="All of them" actions={<Button>New</Button>} />);
    expect(screen.getByRole("heading", { level: 1, name: "Projects" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New" })).toBeInTheDocument();
  });
});

describe("Dialog", () => {
  function Example({ onSave }: { onSave: () => void }) {
    return (
      <Dialog>
        <DialogTrigger asChild>
          <Button>Open</Button>
        </DialogTrigger>
        <DialogContent title="New project" description="Holds documents.">
          <Input aria-label="Name" />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <Button onClick={onSave}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  it("opens with its title and description, and closes with Escape", async () => {
    const user = userEvent.setup();
    render(<Example onSave={() => {}} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("dialog", { name: "New project" });
    expect(dialog).toHaveAccessibleDescription("Holds documents.");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("closes from the close button and from Cancel, and keeps focus inside", async () => {
    const user = userEvent.setup();
    render(<Example onSave={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await screen.findByRole("dialog");
    expect(screen.getByRole("dialog")).toContainElement(document.activeElement as HTMLElement);
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("Tabs", () => {
  it("shows the panel of the selected tab and supports the arrow keys", async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="one">
        <TabsList>
          <TabsTrigger value="one">One</TabsTrigger>
          <TabsTrigger value="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">First panel</TabsContent>
        <TabsContent value="two">Second panel</TabsContent>
      </Tabs>,
    );
    expect(screen.getByRole("tab", { name: "One" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("First panel")).toBeVisible();
    await user.click(screen.getByRole("tab", { name: "Two" }));
    expect(screen.getByText("Second panel")).toBeVisible();
    expect(screen.queryByText("First panel")).toBeNull();
    screen.getByRole("tab", { name: "Two" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "One" })).toHaveFocus();
  });
});

describe("DropdownMenu", () => {
  it("opens from the trigger and runs the chosen item", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button aria-label="More">…</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Open</DropdownMenuItem>
          <DropdownMenuItem tone="danger" onSelect={onDelete}>
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await user.click(screen.getByRole("button", { name: "More" }));
    const delete_ = await screen.findByRole("menuitem", { name: "Delete" });
    expect(delete_.className).toContain("text-danger");
    await user.click(delete_);
    expect(onDelete).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });
});
