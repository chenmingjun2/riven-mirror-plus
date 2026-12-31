<template>
  <div class="login-container">
    <div class="login-bg"></div>
    <a-form :rules="rules" :model="user" class="login-box" @finish="onSubmit" @finish-failed="onFinishFailed">
      <a-form-item name="login">
        <ui-input :placeholder="$t('app.loginHint')" type="email" v-model="user.login">
          <template #prefix><WfIcon type="mail" class="input-icon"/></template>
        </ui-input>
      </a-form-item>
      <a-form-item>
        <input type="submit" class="block btn-login" :value="$t('app.sendreset')">
      </a-form-item>
    </a-form>
  </div>
</template>
<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import { animate } from "animejs";
import "@/less/login.less";

@Component({ components: {} })
class ForgetPass extends Vue  {
  user = {
    login: "",
  }

  isLogin = true
  get loading(): boolean {
    return this.$store.getters.loginLoading;
  }
  resetpassword(user: { login: string }): any {
    return this.$store.dispatch("resetpassword", user);
  }

  get rules() {
    return {
      login: [
        { type: 'email', message: this.$t("app.emailcheck"), trigger: 'blur' },
      ],
    }

  }
  onSubmit() {
    this.resetpassword(this.user);
  }
  onFinishFailed() {
    animate(".login-box", {
      keyframes: [{ translateX: -8 }, { translateX: 8 }, { translateX: 0 }],
      loop: 5,
      duration: 40,
      alternate: true,
      ease: "inOutSine",
    });
  }
}

export default toNative(ForgetPass);
</script>
