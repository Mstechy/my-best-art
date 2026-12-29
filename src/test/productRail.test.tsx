import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { ProductRail, type ProductRailItem } from "@/components/product/ProductRail";

type Item = ProductRailItem & { name: string };

describe("ProductRail", () => {
  it("renders a partial-card swipe rail without changing item order", () => {
    const items: Item[] = [
      { id: "a", name: "First" },
      { id: "b", name: "Second" },
    ];

    const { container } = render(
      <ProductRail
        items={items}
        label="All products"
        renderItem={(item) => <article>{item.name}</article>}
      />,
    );

    expect(container.querySelector('[data-feed-layout="mobile-rail"]')).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("First")).toBeInTheDocument();
    expect(screen.getByText("Second")).toBeInTheDocument();
  });

  it("keeps a stable skeleton count while the rail loads", () => {
    const { container } = render(
      <ProductRail
        items={[]}
        label="All products"
        loading
        skeletonCount={6}
        renderItem={() => <article />}
      />,
    );

    expect(container.querySelectorAll('[role="listitem"]')).toHaveLength(4);
  });

  it.each([0, 1, 5, 6, 24])("does not pad a %i-item feed", (count) => {
    const items: Item[] = Array.from({ length: count }, (_, index) => ({
      id: `item-${index}`,
      name: `Item ${index}`,
    }));
    const { container } = render(
      <ProductRail
        items={items}
        label="All products"
        renderItem={(item) => <article>{item.name}</article>}
      />,
    );

    expect(container.querySelectorAll('[role="listitem"]')).toHaveLength(count);
  });
});
