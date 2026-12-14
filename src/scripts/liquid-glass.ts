// Upstream GlassLayer and GlassLens run in portals so Astro links and Svelte
// controls keep their native events, focus and ownership across Swup visits.
import { createElement } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { getGlassEngine } from "../vendor/liquid-glass/engine";
import { GlassLayer, type GlassOptics } from "../vendor/liquid-glass/glass-layer";
import { GlassLens } from "../vendor/liquid-glass/glass-lens";

const optics: GlassOptics = {
    bendMode: "bezel", refraction: 1.65, rimShine: .45, dispersion: 0,
    caustic: 0, saturation: 1, shadow: .38, mirror: .45,
    rim: .72, inner: .7, reflection: .65,
    dark: { tint: .72 },
};
// GlassLens owns motion. A separate resting layer leaves the link's real
// text sharp and keeps the rim lit after the drag canvas clears.
const restingOptics: GlassOptics = {
    ...optics, rimShine: .9, rim: 1.1, reflection: .95,
    shadow: .52, bendDepth: .55, refraction: 1.9,
    dark: { tint: .87 },
};
const surfaces = ".card-base, .float-panel, #search-bar, #search-bar-inside";
const buttons = [
    ".btn-regular", ".btn-card:not(.disabled)", "#navbar button.btn-plain",
    "#navbar > .card-base > a", "#search-switch", "#back-to-top-btn",
].join(",");

export function mountGlass() {
    const nav = document.querySelector<HTMLElement>("#navbar nav");
    if (!nav || !getGlassEngine()) return;
    const root = createRoot(document.createDocumentFragment());
    const highlight = document.createElement("span");
    highlight.dataset.glassHighlight = "";
    highlight.dataset.glassHost = "";
    highlight.ariaHidden = "true";
    nav.dataset.glassHost = "";
    const ids = new WeakMap<Element, string>();
    let serial = 0;
    const visible = new Set<HTMLElement>();
    const observed = new Set<HTMLElement>();
    const motion = matchMedia("(prefers-reduced-motion: reduce)");

    function render() {
        if (!nav) return;
        const selected = nav.querySelector<HTMLAnchorElement>("a[aria-current]");
        if (selected !== highlight.parentElement) {
            if (selected) selected.prepend(highlight);
            else highlight.remove();
            highlight.dispatchEvent(new Event("glass-measure"));
        }
        const layers = [createPortal(createElement(GlassLens, {
            value: selected?.pathname ?? null,
        }), nav, "navigation")];
        if (selected) {
            layers.push(createPortal(createElement(GlassLayer, {
                optics: restingOptics, swell: false, blur: 2, tint: .62,
                except: "#navbar nav, .float-panel",
            }), highlight, "resting-lens"));
        }
        for (const host of visible) {
            if (host.closest(".float-panel-closed")) continue;
            const control = host.matches(buttons) && !host.matches(surfaces);
            const panel = host.matches(".float-panel, #navbar > .card-base");
            const inBar = host.closest("#top-row");
            layers.push(createPortal(createElement(GlassLayer, {
                optics, swell: control && !motion.matches,
                blur: control ? 1.5 : panel ? 9 : 4,
                tint: control ? .3 : panel ? .63 : .61,
                except: panel ? "#top-row" : inBar ? ".float-panel, #main-grid" : control ? "#top-row, .btn-regular" : "#main-grid, #top-row",
            }), host, ids.get(host)));
        }
        root.render(layers);
    }

    // Keep GPU textures bounded on long archives and high-DPI phones.
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            const host = entry.target as HTMLElement;
            const {width, height} = entry.boundingClientRect;
            const ratio = Math.min(2, devicePixelRatio);
            if (entry.isIntersecting && observed.has(host) &&
                Math.max(width, height) * ratio < 3600 && width * height * ratio ** 2 < 3200000) {
                visible.add(host);
            } else visible.delete(host);
        }
        render();
    }, {rootMargin: "100px"});

    // Let the navigation lens move first. New content already has the CSS
    // glass fallback, so its WebGL snapshots can wait for the slide to finish.
    let arriving = false;
    function refresh() {
        for (const host of observed) {
            if (host.isConnected) continue;
            observer.unobserve(host);
            observed.delete(host);
            visible.delete(host);
        }
        for (const host of document.querySelectorAll<HTMLElement>(surfaces + "," + buttons)) {
            if (observed.has(host) || host.closest("astro-island[ssr]")) continue;
            if (arriving && host.closest("main")) continue;
            observed.add(host);
            ids.set(host, String(++serial));
            host.dataset.glassHost = "";
            observer.observe(host);
        }
        render();
    }
    const panels = new MutationObserver(render);
    for (const panel of document.querySelectorAll("#navbar .float-panel, #light-dark-panel")) {
        panels.observe(panel, {attributes: true, attributeFilter: ["class"]});
    }
    let resume: number;
    document.addEventListener("ash:navigation", () => {
        clearTimeout(resume);
        arriving = !motion.matches;
        refresh();
        if (arriving) {
            resume = window.setTimeout(() => {
                arriving = false;
                refresh();
            }, 200);
        }
    });
    document.addEventListener("astro:hydrate", refresh, true);
    motion.addEventListener("change", render);
    let dark = document.documentElement.classList.contains("dark");
    new MutationObserver(() => {
        const next = document.documentElement.classList.contains("dark");
        if (next === dark) return;
        dark = next;
        highlight.dispatchEvent(new Event("glass-measure"));
        for (const el of visible) el.dispatchEvent(new Event("glass-measure"));
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    refresh();
}
