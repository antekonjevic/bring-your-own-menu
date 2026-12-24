<script setup lang="ts">
import type { MenuView } from '../view';
import Icon from './Icon.vue';

defineProps<{ view: MenuView }>();
</script>

<template>
  <dl
    v-if="view.venue.address || view.venue.hours || view.venue.wifi || view.venue.phone.length"
    class="info"
    :aria-label="view.labels.info"
  >
    <div v-if="view.venue.address" class="info__row">
      <dt><Icon name="ui-address" /><span class="vh" v-bind="view.labelAttrs">{{ view.labels.address }}</span></dt>
      <dd v-bind="view.venue.addressAttrs">{{ view.venue.address }}</dd>
    </div>
    <div v-if="view.venue.hours" class="info__row">
      <dt><Icon name="ui-hours" /><span class="vh" v-bind="view.labelAttrs">{{ view.labels.hours }}</span></dt>
      <dd class="pre" v-bind="view.venue.hoursAttrs">{{ view.venue.hours }}</dd>
    </div>
    <div v-if="view.venue.wifi" class="info__row">
      <dt><Icon name="ui-wifi" /><span class="vh" v-bind="view.labelAttrs">{{ view.labels.wifi }}</span></dt>
      <dd>
        <span class="info__wifi" v-bind="view.ltr">{{ view.venue.wifi.network }}</span>
        <span v-if="view.venue.wifi.password" class="info__password">
          <span class="info__label" v-bind="view.labelAttrs">{{ view.labels.wifiPassword }}</span>
          <span class="info__secret" v-bind="view.ltr">{{ view.venue.wifi.password }}</span>
        </span>
      </dd>
    </div>
    <div v-if="view.venue.phone.length" class="info__row">
      <dt><Icon name="ui-phone" /><span class="vh" v-bind="view.labelAttrs">{{ view.labels.phone }}</span></dt>
      <dd>
        <template v-for="(part, i) in view.venue.phone" :key="i">
          <a v-if="part.href" :href="part.href" v-bind="view.ltr">{{ part.text }}</a>
          <span v-else v-bind="view.ltr">{{ part.text }}</span>
        </template>
      </dd>
    </div>
  </dl>
</template>
