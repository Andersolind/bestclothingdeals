<template>
  <span class="vd-sprite" aria-hidden="true">
    <!-- Outerwear / Jacket pixel sprite -->
    <svg v-if="name === 'outerwear'" viewBox="0 0 24 24" shape-rendering="crispEdges">
      <path class="px-o" d="M7 2h10v2H7zM4 4h3v2H4zM17 4h3v2h-3zM2 6h2v11H2zM20 6h2v11h-2zM4 17h2v4H4zM18 17h2v4h-2zM6 21h12v2H6z" />
      <rect class="px-b" x="6" y="4" width="12" height="17" />
      <rect class="px-l" x="4" y="6" width="3" height="11" />
      <rect class="px-l" x="17" y="6" width="3" height="11" />
      <rect class="px-y" x="9" y="4" width="6" height="3" />
      <rect class="px-o" x="11" y="7" width="2" height="14" />
      <rect class="px-h" x="7" y="8" width="3" height="2" />
      <rect class="px-d" x="6" y="18" width="12" height="3" />
    </svg>

    <!-- Footwear / Sneaker pixel sprite -->
    <svg v-else-if="name === 'footwear'" viewBox="0 0 24 24" shape-rendering="crispEdges">
      <path class="px-o" d="M5 7h5v2H5zM4 9h1v7H4zM10 9h3v2h-3zM13 11h4v2h-4zM17 13h4v2h-4zM20 15h2v3h-2zM3 16h1v3H3zM4 19h17v2H4z" />
      <path class="px-b" d="M5 9h5v7H5zM10 11h3v5h-3zM13 13h4v3h-4zM17 15h3v1h-3z" />
      <rect class="px-y" x="9" y="10" width="2" height="4" />
      <rect class="px-h" x="6" y="10" width="2" height="2" />
      <rect class="px-w" x="4" y="16" width="16" height="3" />
      <rect class="px-d" x="5" y="18" width="14" height="1" />
    </svg>

    <!-- Bottoms / Denim pixel sprite -->
    <svg v-else-if="name === 'bottoms'" viewBox="0 0 24 24" shape-rendering="crispEdges">
      <path class="px-o" d="M5 3h14v2H5zM5 5h1v16H5zM18 5h1v16h-1zM6 21h5v1H6zM13 21h5v1h-5zM11 11h2v10h-2z" />
      <rect class="px-b" x="6" y="5" width="12" height="6" />
      <rect class="px-b" x="6" y="11" width="5" height="10" />
      <rect class="px-b" x="13" y="11" width="5" height="10" />
      <rect class="px-y" x="6" y="5" width="12" height="2" />
      <rect class="px-h" x="7" y="8" width="2" height="6" />
      <rect class="px-d" x="15" y="12" width="2" height="8" />
    </svg>

    <!-- Bags / Tote pixel sprite -->
    <svg v-else-if="name === 'bags'" viewBox="0 0 24 24" shape-rendering="crispEdges">
      <path class="px-o" d="M8 3h8v2H8zM7 5h2v4H7zM15 5h2v4h-2zM4 8h16v2H4zM3 10h2v10H3zM19 10h2v10h-2zM5 20h14v2H5z" />
      <rect class="px-b" x="5" y="10" width="14" height="10" />
      <rect class="px-h" x="6" y="11" width="4" height="3" />
      <rect class="px-y" x="9" y="12" width="6" height="3" />
      <rect class="px-d" x="5" y="17" width="14" height="3" />
    </svg>

    <!-- Tops / Hoodie & Tee pixel sprite -->
    <svg v-else viewBox="0 0 24 24" shape-rendering="crispEdges">
      <path class="px-o" d="M6 2h4v2H6zM14 2h4v2h-4zM3 4h3v2H3zM18 4h3v2h-3zM1 6h2v6H1zM21 6h2v6h-2zM3 12h2v9H3zM19 12h2v9h-2zM5 21h14v2H5z" />
      <rect class="px-b" x="5" y="4" width="14" height="17" />
      <rect class="px-l" x="3" y="6" width="4" height="6" />
      <rect class="px-l" x="17" y="6" width="4" height="6" />
      <rect class="px-h" x="5" y="5" width="5" height="3" />
      <rect class="px-y" x="5" y="10" width="14" height="3" />
      <rect class="px-e" x="6" y="10" width="5" height="1" />
      <rect class="px-d" x="5" y="18" width="14" height="3" />
    </svg>

    <i class="vd-sprite__shadow"></i>
    <i class="vd-sprite__spark vd-sprite__spark--a"></i>
    <i class="vd-sprite__spark vd-sprite__spark--b"></i>
  </span>
</template>

<script setup>
defineProps({
  name: { type: String, default: 'tops' },
});
</script>
