<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte";
import { url } from "@utils/url-utils.ts";
import { onMount } from "svelte";
import type { SearchResult } from "@/global";

let keyword = "";
let result: SearchResult[] = [];
let isSearching = false;
let ready = false;
let serial = 0;
let hint = "Ctrl K";
let desktop: HTMLInputElement;
let mobile: HTMLInputElement;
let panel: HTMLDivElement;
let toggle: HTMLButtonElement;

function openSearch() {
    document.getElementById("nav-menu-panel")?.classList.add("float-panel-closed");
    panel.classList.remove("float-panel-closed");
    const input = desktop.offsetWidth ? desktop : mobile;
    input.focus({ preventScroll: true });
    input.select();
}

function togglePanel() {
    if (panel.classList.contains("float-panel-closed")) openSearch();
    else panel.classList.add("float-panel-closed");
}

function shortcut(event: KeyboardEvent) {
    if (event.isComposing || event.defaultPrevented) return;
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
        event.key.toLowerCase() === "k") {
        event.preventDefault();
        openSearch();
        return;
    }
    if (panel.classList.contains("float-panel-closed") ||
        (event.target !== desktop && !panel.contains(event.target as Node))) return;
    if (event.key === "Escape") {
        panel.classList.add("float-panel-closed");
        if (desktop.offsetWidth) (document.activeElement as HTMLElement)?.blur();
        else toggle.focus();
    } else if (event.target === desktop || event.target === mobile) {
        const first = panel.querySelector<HTMLAnchorElement>("a[data-result]");
        if (event.key === "Enter" && first) first.click();
        if (event.key === "ArrowDown" && first) {
            event.preventDefault();
            first.focus();
        }
    }
}

onMount(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) hint = "⌘ K";
    const init = () => { ready = !!window.pagefind?.search; };
    init();
    document.addEventListener("pagefindready", init);
    window.addEventListener("keydown", shortcut);
    return () => {
        window.removeEventListener("keydown", shortcut);
        document.removeEventListener("pagefindready", init);
    };
});

// Only the most recent query can update the suggestions.
async function search(query: string, loaded: boolean) {
    const id = ++serial;
    result = [];
    isSearching = false;
    if (!query || !loaded) return;
    isSearching = true;
    try {
        const response = await window.pagefind.search(query);
        if (id !== serial) return;
        const hits = await Promise.all(response.results.slice(0, 8).map(item => item.data()));
        if (id === serial) result = hits;
    } catch (error) {
        console.warn("Search unavailable", error);
    } finally {
        if (id === serial) isSearching = false;
    }
}
$: search(keyword.trim(), ready);
</script>

<!-- search bar for desktop view -->
<div id="search-bar" class="relative hidden lg:flex transition-all items-center h-11 mr-2 rounded-lg
      bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
      dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10
">
    <Icon icon="material-symbols:search" class="absolute text-[1.25rem] pointer-events-none ml-3 transition my-auto text-black/30 dark:text-white/30"></Icon>
    <input placeholder="{i18n(I18nKey.search)}" bind:this={desktop} bind:value={keyword} aria-label="搜索文章" aria-keyshortcuts="Control+k Meta+k" on:focus={() => panel.classList.remove("float-panel-closed")} on:click={() => panel.classList.remove("float-panel-closed")}
           class="transition-all pl-10 text-sm bg-transparent outline-0
         h-full w-40 active:w-60 focus:w-60 text-black/50 dark:text-white/50"
    >
    {#if !keyword}<kbd aria-hidden="true">{hint}</kbd>{/if}
</div>

<!-- toggle btn for phone/tablet view -->
<button bind:this={toggle} on:click={togglePanel} aria-label="搜索文章" id="search-switch"
        class="btn-plain scale-animation lg:!hidden rounded-lg w-11 h-11 active:scale-90">
    <Icon icon="material-symbols:search" class="text-[1.25rem]"></Icon>
</button>

<!-- search panel -->
<div bind:this={panel} id="search-panel" class="float-panel float-panel-closed search-panel absolute md:w-[30rem]
top-20 left-4 md:left-[unset] right-4 shadow-2xl rounded-2xl p-2">
	<a href={url("/search/")} class="btn-plain !justify-start rounded-lg h-10 px-3 mb-1 text-sm font-bold">
		<Icon icon="material-symbols:tune-rounded" class="text-lg mr-2"></Icon>高级搜索与筛选
	</a>

    <!-- search bar inside panel for phone/tablet -->
    <div id="search-bar-inside" class="flex relative lg:hidden transition-all items-center h-11 rounded-xl
      bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
      dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10
  ">
        <Icon icon="material-symbols:search" class="absolute text-[1.25rem] pointer-events-none ml-3 transition my-auto text-black/30 dark:text-white/30"></Icon>
        <input placeholder="搜索文章" aria-label="搜索文章" bind:this={mobile} bind:value={keyword}
               class="pl-10 absolute inset-0 text-sm bg-transparent outline-0
               focus:w-60 text-black/50 dark:text-white/50"
        >
    </div>

    <div class="text-sm text-50 px-3 py-2" aria-live="polite">
        {#if !keyword.trim()}输入关键词搜索正文，按 Esc 关闭
        {:else if !ready}全文索引暂不可用，请使用高级搜索
        {:else if isSearching}正在搜索…
        {:else if !result.length}没找到相关文章，试试其他关键词
        {:else}按 Enter 打开第一条结果{/if}
    </div>
    {#each result as item}
        <a data-result href={item.url}
           class="transition first-of-type:mt-2 lg:first-of-type:mt-0 group block
       rounded-xl text-lg px-3 py-2 hover:bg-[var(--btn-plain-bg-hover)] active:bg-[var(--btn-plain-bg-active)]">
            <div class="transition text-90 inline-flex font-bold group-hover:text-[var(--primary)]">
                {item.meta.title}<Icon icon="fa6-solid:chevron-right" class="transition text-[0.75rem] translate-x-1 my-auto text-[var(--primary)]"></Icon>
            </div>
            <div class="transition text-sm text-50">
                {@html item.excerpt}
            </div>
        </a>
    {/each}
</div>

<style>
  kbd {
    position: absolute;
    right: .85rem;
    font: 500 .72rem system-ui;
    padding: .1rem .4rem;
    border: 1px solid var(--line-color);
    color: var(--secondary);
    border-radius: .4rem;
    pointer-events: none;
  }
  #search-bar:focus-within kbd { display: none; }
  input:focus {
    outline: 0;
  }
  .search-panel {
    max-height: calc(100vh - 100px);
    overflow-y: auto;
  }
</style>
