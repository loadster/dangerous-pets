<template>
  <div data-testid="not-found" class="mx-auto max-w-screen-sm space-y-8 text-center">
    <h2>404: This Page Has Been Eaten</h2>
    <img src="/images/plague_rat.png" alt="Plague Rat" title="The culprit" width="128" height="128" class="mx-auto"/>
    <p>Something in the store got hungry. We're looking into it from a safe distance.</p>
    <p><router-link to="/shop" class="underline">Back to the pets &rarr;</router-link></p>
  </div>
</template>
