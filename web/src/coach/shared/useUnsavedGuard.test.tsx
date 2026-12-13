import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { useUnsavedGuard } from "./useUnsavedGuard";

function Page({ dirty }: { dirty: boolean }) {
  useUnsavedGuard(dirty);
  return null;
}

function leave(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

function show(dirty: boolean) {
  const router = createMemoryRouter([{ path: "/", element: <Page dirty={dirty} /> }]);
  return render(<RouterProvider router={router} />);
}

test("guardWarnsOnlyWhenDirty", () => {
  const dirty = show(true);
  expect(leave()).toBe(true);
  dirty.unmount();
  expect(leave()).toBe(false);
  show(false);
  expect(leave()).toBe(false);
});
