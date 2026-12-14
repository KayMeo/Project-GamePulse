<script setup lang="ts">
import { Search, ChevronDown, X } from "lucide-vue-next";
import type { GameSort } from "../../types/catalog";

const search = defineModel<string>("search", {
  required: true,
});

const genre = defineModel<string>("genre", {
  required: true,
});

const price = defineModel<string>("price", {
  required: true,
});

const sort = defineModel<GameSort>("sort", {
  required: true,
});

const genres = [
  "Action",
  "Adventure",
  "Casual",
  "Indie",
  "RPG",
  "Racing",
  "Simulation",
  "Sports",
  "Strategy",
  "Free To Play",
];

const sortOptions: {
  value: GameSort;
  label: string;
}[] = [
  { value: "players", label: "Most played" },
  { value: "rating", label: "Top rated" },
  { value: "discount", label: "Best discounts" },
  { value: "newest", label: "Newest releases" },
  { value: "price_asc", label: "Price: Low to high" },
  { value: "price_desc", label: "Price: High to low" },
  { value: "name", label: "Name: A–Z" },
];

function resetFilters() {
  search.value = "";
  genre.value = "";
  price.value = "";
  sort.value = "players";
}
</script>

<template>
  <div class="filters">
    <div class="search-field">
      <Search :size="19" />

      <input
        v-model="search"
        type="search"
        placeholder="Search games..."
        aria-label="Search games"
      />

      <button
        v-if="search"
        class="clear-search"
        aria-label="Clear search"
        @click="search = ''"
      >
        <X :size="16" />
      </button>
    </div>

    <div class="filter-row">
      <div class="select-field">
        <select v-model="genre" aria-label="Genre">
          <option value="">All genres</option>

          <option
            v-for="item in genres"
            :key="item"
            :value="item"
          >
            {{ item }}
          </option>
        </select>

        <ChevronDown :size="16" />
      </div>

      <div class="select-field">
        <select v-model="price" aria-label="Price">
          <option value="">All prices</option>
          <option value="free">Free to play</option>
          <option value="paid">Paid games</option>
        </select>

        <ChevronDown :size="16" />
      </div>

      <div class="select-field">
        <select v-model="sort" aria-label="Sort games">
          <option
            v-for="item in sortOptions"
            :key="item.value"
            :value="item.value"
          >
            {{ item.label }}
          </option>
        </select>

        <ChevronDown :size="16" />
      </div>

      <button
        v-if="search || genre || price || sort !== 'players'"
        class="reset-button"
        @click="resetFilters"
      >
        Reset filters
      </button>
    </div>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.search-field {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 16px;
  min-height: 48px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  transition: border-color var(--duration-fast);
}

.search-field:focus-within {
  border-color: var(--color-primary);
}

.search-field input {
  flex: 1;
  min-width: 0;
  padding: 12px 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--color-text);
}

.search-field input:focus-visible {
  outline: none;
}

.search-field input::placeholder {
  color: var(--color-text-muted);
}

.search-field input::-webkit-search-cancel-button {
  display: none;
}

.clear-search {
  display: grid;
  place-items: center;
  padding: 5px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
}

.clear-search:hover {
  background: var(--color-surface-hover);
  color: var(--color-text);
}

.filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.select-field {
  position: relative;
  min-width: 150px;
}

.select-field select {
  width: 100%;
  appearance: none;
  padding: 10px 36px 10px 14px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  cursor: pointer;
  transition: border-color var(--duration-fast);
}

.select-field select:hover {
  border-color: var(--color-border-hover);
}

.select-field svg {
  position: absolute;
  top: 50%;
  right: 12px;
  transform: translateY(-50%);
  pointer-events: none;
  color: var(--color-text-muted);
}

.reset-button {
  padding: 10px;
  border: none;
  background: transparent;
  color: var(--color-primary);
  font-size: var(--font-sm);
  cursor: pointer;
}

.reset-button:hover {
  color: var(--color-primary-hover);
}

@media (max-width: 600px) {
  .select-field {
    flex: 1 1 140px;
    min-width: 0;
  }
}
</style>
