<template>
  <div v-if="pet" class="space-y-12" data-testid="pet-detail">
    <p><router-link to="/shop" class="underline" data-testid="back-to-shop">&larr; All pets</router-link></p>
    <div class="flex flex-col md:flex-row gap-8 items-start">
      <img :src="pet.image" :alt="pet.name" :title="pet.name" width="256" height="256" class="panel p-0 w-64 h-64 shrink-0" data-testid="pet-image"/>
      <div class="space-y-4 grow">
        <h2 class="mt-0 text-retro-h3" data-testid="pet-name">{{ pet.name }}</h2>
        <p data-testid="pet-description">{{ pet.description }}</p>
        <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
          <dt class="muted">Type</dt><dd data-testid="pet-type">{{ pet.type }}</dd>
          <dt class="muted">Danger</dt><dd><DangerMeter :danger="pet.danger"/> <span data-testid="pet-danger">{{ pet.danger }}</span>/10</dd>
          <dt class="muted">Temperament</dt><dd>{{ pet.temperament }}</dd>
          <dt class="muted">Diet</dt><dd>{{ pet.diet }}</dd>
          <dt class="muted">Stock</dt>
          <dd data-testid="pet-stock">
            <template v-if="pet.flashSale">{{ pet.flashSaleActive ? `${pet.stock} left in this flash sale` : 'Flash sale only' }}</template>
            <template v-else-if="pet.stock === null">Plenty (we breed them out back)</template>
            <template v-else>{{ pet.stock > 0 ? `${pet.stock} left` : 'Sold out' }}</template>
          </dd>
          <dt class="muted">Reviews</dt>
          <dd data-testid="pet-rating">{{ pet.reviews.average ? `${stars(Math.round(pet.reviews.average))} ${pet.reviews.average} (${pet.reviews.count})` : 'None yet' }}</dd>
        </dl>
        <p v-if="pet.waiverRequired" class="border-2 border-retro-red p-2" data-testid="waiver-required-notice">
          ⚠ This pet requires a signed liability waiver at checkout.
        </p>
        <div class="flex items-center gap-4">
          <span class="text-retro-large"><span class="text-retro-gold">@</span>{{ pet.price }}</span>
          <span v-if="pet.listPrice" class="line-through muted">@{{ pet.listPrice }}</span>
          <button class="px-4 py-1" :disabled="!pet.available || adding" data-testid="add-to-bag-button" @click="addToBag">
            {{ pet.available ? 'Add to Bag' : 'Unavailable' }}
          </button>
        </div>
        <p v-if="pet.flashSale && !pet.flashSaleActive" class="muted">Next flash sale: {{ new Date(pet.nextFlashSaleAt).toLocaleTimeString() }}</p>
      </div>
    </div>

    <section class="space-y-6" data-testid="reviews">
      <h2>Reviews</h2>
      <div v-for="review in pendingReviews" :key="review.id" class="border-2 border-dashed border-white/50 p-4" data-testid="pending-review">
        <div><span class="text-retro-gold">{{ stars(review.rating) }}</span> <span class="muted">by you, awaiting moderation by the Plague Rat</span></div>
        <p class="mt-2">{{ review.body }}</p>
      </div>
      <div v-for="review in reviews" :key="review.id" class="border-b-2 border-white/20 pb-4" :data-testid="`review-${review.id}`">
        <div>
          <span class="text-retro-gold">{{ stars(review.rating) }}</span>
          <span class="muted"> by {{ review.author }}</span>
          <span v-if="review.verifiedOwner" class="badge border-retro-green ml-2">Verified owner</span>
        </div>
        <p class="mt-2">{{ review.body }}</p>
      </div>
      <button v-if="nextPage" class="px-4 py-1" :disabled="loadingReviews" data-testid="load-more-reviews" @click="loadReviews">
        {{ loadingReviews ? 'Loading...' : `Load more reviews (${reviews.length} of ${totalReviews})` }}
      </button>

      <form v-if="store.loggedIn" class="panel space-y-4" data-testid="review-form" @submit.prevent="submitReview">
        <h3 class="mt-0 text-retro-h2">Write a review</h3>
        <fieldset class="flex flex-wrap gap-4">
          <legend class="mb-2">Rating</legend>
          <label v-for="n in 5" :key="n" class="flex items-center gap-1 cursor-pointer">
            <input type="radio" name="rating" :value="n" v-model.number="rating" :data-testid="`review-rating-${n}`"/>
            {{ n }}★
          </label>
        </fieldset>
        <label class="flex flex-col gap-1">
          <span>Your review</span>
          <textarea v-model="body" name="body" rows="3" maxlength="500" class="p-2" data-testid="review-body" placeholder="How many fingers do you have left?"></textarea>
        </label>
        <ul v-if="reviewErrors.length" class="text-retro-red" data-testid="review-errors">
          <li v-for="error in reviewErrors" :key="error.field">{{ error.message }}</li>
        </ul>
        <button type="submit" class="px-4 py-1" :disabled="submitting" data-testid="review-submit">Submit Review</button>
      </form>
      <p v-else class="muted"><router-link to="/" class="underline">Log in</router-link> to write a review.</p>
    </section>
  </div>
  <div v-else-if="notFound" data-testid="pet-not-found" class="space-y-4">
    <h2>No such pet</h2>
    <p>It may have escaped. <router-link to="/shop" class="underline">Back to the shop</router-link></p>
  </div>
  <div v-else class="muted" data-testid="pet-loading">Consulting the bestiary...</div>
</template>

<script>
import DangerMeter from '@/components/DangerMeter.vue';
import api from '@/utils/api';
import { sounds } from '@/utils/sound';
import { store, errorMessageFrom } from '@/store';

export default {
  components: {
    DangerMeter
  },
  data() {
    return {
      store,
      pet: null,
      notFound: false,
      adding: false,
      reviews: [],
      pendingReviews: [],
      totalReviews: 0,
      nextPage: 1,
      loadingReviews: false,
      rating: 5,
      body: '',
      reviewErrors: [],
      submitting: false
    };
  },
  watch: {
    '$route.params.id': {
      immediate: true,
      handler(id) {
        if (id) {
          this.load(id);
        }
      }
    }
  },
  methods: {
    stars(n) {
      return '★'.repeat(n) + '☆'.repeat(5 - n);
    },
    async load(id) {
      this.pet = null;
      this.notFound = false;
      this.reviews = [];
      this.pendingReviews = [];
      this.nextPage = 1;

      try {
        this.pet = await api.pets.get(id);
        document.title = `Dangerous Pets | ${this.pet.name}`;
        await this.loadReviews();
      } catch (err) {
        if (err.response?.status === 404) {
          this.notFound = true;
        } else {
          store.showError(errorMessageFrom(err, 'Could not load that pet.'));
        }
      }
    },
    async loadReviews() {
      this.loadingReviews = true;

      try {
        const page = await api.pets.reviews(this.pet.id, this.nextPage, 5);

        this.reviews.push(...page.reviews);

        if (page.page === 1) {
          this.pendingReviews = page.yourPendingReviews;
        }

        this.totalReviews = page.total;
        this.nextPage = page.next ? page.page + 1 : null;
      } catch (err) {
        store.showError(errorMessageFrom(err, 'Could not load reviews.'));
      } finally {
        this.loadingReviews = false;
      }
    },
    async addToBag() {
      if (!store.loggedIn) {
        store.showError('Register or log in before you take one home!');
        this.$router.push('/');
        return;
      }

      this.adding = true;

      try {
        await api.bag.add(this.pet.id);
        await store.refreshBag();
        sounds.add();
        store.showNotice(`${this.pet.name} added to your bag.`);
      } catch (err) {
        sounds.error();
        store.showError(errorMessageFrom(err, 'Could not add that pet to your bag'));
      } finally {
        this.adding = false;
      }
    },
    async submitReview() {
      this.submitting = true;
      this.reviewErrors = [];

      try {
        const result = await api.pets.review(this.pet.id, this.rating, this.body);

        this.pendingReviews.unshift(result.review);
        this.body = '';
        store.showNotice(result.message);
      } catch (err) {
        this.reviewErrors = err.response?.data?.errors || [{ field: 'form', message: errorMessageFrom(err, 'Could not submit your review.') }];
      } finally {
        this.submitting = false;
      }
    }
  }
};
</script>
