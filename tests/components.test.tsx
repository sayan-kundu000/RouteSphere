import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CustomerTracker } from "@/components/CustomerTracker";

describe("RouteSphere UI Components (Assessment 01)", () => {
  it("renders the Customer Live Tracking Portal with tracking input and quick-lookup pills", () => {
    render(<CustomerTracker />);
    expect(screen.getByText(/Customer Live Tracking Portal/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Track Shipment/i })).toBeInTheDocument();
    expect(screen.getByText("RS-2026-9001")).toBeInTheDocument();
  });
});
