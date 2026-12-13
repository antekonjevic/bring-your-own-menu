<script setup lang="ts">
import type { MenuView } from '../view';
import Icon from './Icon.vue';

defineProps<{ view: MenuView }>();
</script>

<template>
  <dl
    v-if="view.venue.address || view.venue.hours || view.venue.wifi || view.venue.phone"
    class="info"
    :aria-label="view.labels.info"
  >
    <div v-if="view.venue.address" class="info__row">
      <dt><Icon name="ui-address" /><span class="vh">{{ view.labels.address }}</span></dt>
      <dd>{{ view.venue.address }}</dd>
    </div>
    <div v-if="view.venue.hours" class="info__row">
      <dt><Icon name="ui-hours" /><span class="vh">{{ view.labels.hours }}</span></dt>
      <dd class="pre">{{ view.venue.hours }}</dd>
    </div>
    <div v-if="view.venue.wifi" class="info__row">
      <dt><Icon name="ui-wifi" /><span class="vh">{{ view.labels.wifi }}</span></dt>
      <dd>
        <span class="info__wifi">{{ view.venue.wifi.network }}</span>
        <span v-if="view.venue.wifi.password" class="info__wifi">
          <span class="info__label">{{ view.labels.wifiPassword }}</span>
          <span class="info__secret">{{ view.venue.wifi.password }}</span>
        </span>
      </dd>
    </div>
    <div v-if="view.venue.phone" class="info__row">
      <dt><Icon name="ui-phone" /><span class="vh">{{ view.labels.phone }}</span></dt>
      <dd><a :href="view.venue.phoneHref">{{ view.venue.phone }}</a></dd>
    </div>
  </dl>
</template>
