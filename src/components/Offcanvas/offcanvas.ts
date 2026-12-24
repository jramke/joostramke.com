// The menu: a Dialog whose panel Motion moves. It lives in the layout and stays over client-side
// navigations.
import { createHotkeyStore } from "@zag-js/hotkeys";
import { mount } from "html-primitives";
import { Dialog } from "html-primitives/dialog";
import { Select } from "html-primitives/select";
import { animate, motionValue, springValue, styleEffect } from "motion";
import { TextMorph } from "torph";
import { clamp } from "@/lib/utils";

/** In percent of the width of the panel per second. */
const PUSH = 580;
/** The speed that bends the edge all the way. */
const MAX_VELOCITY = 450;

// The panel is in view until its closing animation is over, so `hidden` is set here.
const NavDialog = Dialog.withParts({
    content: (props) => ({ ...props, hidden: undefined }),
});

let isOpen = false;

const dialog = mount("dialog", "nav", ({ props, part }) =>
    new NavDialog({
        ...props,
        id: props.id,
        initialFocusEl: () => part("content"),
        onOpenChange({ open }) {
            isOpen = open;
            updateToggle();
            toggleButton.ariaLabel = open ? "Close menu" : "Open menu";
            toggleText.update(open ? "close" : "menu");
            if (open) slideIn();
            else slideOut();
        },
    }).init(),
)!;
const panel = dialog.part("content")!;
const toggleButton = dialog.part("trigger")!;
const toggleText = new TextMorph({
    element: dialog.part("toggleText")!,
});
toggleText.update("menu");

/** How far the panel is out of view, in percent of its width. Everything that moves follows it, so it
    can turn around at any time. */
const x = motionValue(100);
/** How far the edge is ahead of the panel, -1 to 1: it bends with the speed. */
const bend = springValue<number>(0, { stiffness: 500, damping: 42 });
const edge = dialog.part<SVGPathElement>("edge")!;
const drawEdge = (amount: number) => {
    const middle = 0.5 - amount * 0.667;
    edge.setAttribute(
        "d",
        `M 1 0 L 0.5 0 C ${middle} 0.25 ${middle} 0.75 0.5 1 L 1 1 Z`,
    );
};
drawEdge(0);
styleEffect(panel, { "--x": x });
bend.on("change", drawEdge);
x.on("change", () => bend.set(clamp(-x.getVelocity() / MAX_VELOCITY, -1, 1)));
x.on("animationComplete", () => {
    bend.set(0);
    if (!isOpen) panel.hidden = true;
});

// Both get a push on top of the speed it has, the harder the farther it has to go.
function slideIn() {
    panel.hidden = false;
    const velocity = x.getVelocity() - PUSH * (x.get() / 100);
    animate(x, 0, {
        type: "spring",
        stiffness: 53,
        damping: 13.5,
        restDelta: 0.01,
        velocity,
    });
}
function slideOut() {
    const velocity = x.getVelocity() + PUSH * (1 - x.get() / 100);
    animate(x, 100, { type: "spring", stiffness: 90, damping: 19, velocity });
}

// On small screens the button is always there, on others it replaces the links once they are gone.
const small = matchMedia("(width < 623px)");
function updateToggle() {
    toggleButton.hidden = !(small.matches || scrollY > 60 || isOpen);
}
updateToggle();
small.addEventListener("change", updateToggle);
addEventListener("scroll", updateToggle, { passive: true });

panel.addEventListener("click", (event) => {
    if ((event.target as Element).closest("a")) dialog.api.setOpen(false);
});

const shortcuts = [
    {
        id: "menu",
        hotkey: "M",
        action: () => dialog.api.setOpen(!isOpen),
        // once per press, also when the key is held
        options: { requireReset: true },
    },
    ...dialog.parts("link").map((link) => ({
        id: link.getAttribute("href")!,
        hotkey: link.dataset.shortcut!,
        enabled: () => isOpen,
        action() {
            link.focus();
            link.click();
        },
    })),
];
const hotkeys = createHotkeyStore({ target: document });

function applyShortcutMode(mode: string) {
    for (const { id } of shortcuts) hotkeys.unregister(id);
    if (mode !== "off") {
        const prefix = mode === "shift" ? "Shift+" : "";
        hotkeys.register(
            shortcuts.map((shortcut) => ({
                ...shortcut,
                hotkey: prefix + shortcut.hotkey,
            })),
        );
    }
    // the keys next to the links
    panel.dataset.shortcuts = mode;
}

const STORAGE_KEY = "shortcuts";
let mode = "single";
// a browser can block the storage, then the choice lasts until the page is closed
try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "shift" || stored === "off") mode = stored;
} catch {}
applyShortcutMode(mode);

// the select in the footer
mount("select", "shortcuts", ({ props }) =>
    new Select({
        ...props,
        defaultValue: [mode],
        onValueChange({ value: [value] }) {
            applyShortcutMode(value!);
            try {
                localStorage.setItem(STORAGE_KEY, value!);
            } catch {}
        },
    }).init(),
);
