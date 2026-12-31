<template>
  <div class="login-container">
    <div class="login-bg"></div>
    <a-form v-loading="loading" :rules="rules" :model="user" class="login-box" @finish="onSubmit" @finish-failed="onFinishFailed">
      <a-form-item name="login">
        <ui-input :placeholder="$t('app.loginHint')" type="text" v-model="user.login">
          <template #prefix><WfIcon type="mail" class="input-icon"/></template>
        </ui-input>
      </a-form-item>
      <a-form-item name="password">
        <ui-input :placeholder="$t('app.passwordHint')" type="password" v-model="user.password">
          <template #prefix><WfIcon type="lock" class="input-icon"/></template>
        </ui-input>
      </a-form-item>
      <a-form-item style="margin-bottom: -14px">
        <input :style="'margin-top:'+(isLogin ? 18 : 8)+'px'" type="submit" class="block btn-login" :class="{'is-disabled': !canLogin}" :disabled="!canLogin" :value="isLogin ? $t('app.loginbtn') : $t('app.registerbtn')">
        <ui-button style="margin-right: 12px;" link @click="isLogin=!isLogin">{{isLogin ? $t('app.registerbtn') : $t('app.loginbtn')}}</ui-button>
        <router-link class="link-btn" to="/forgetpass" v-t="'app.loginforget'"></router-link>
      </a-form-item>
    </a-form>
  </div>
</template>
<script lang="ts">
import { Vue, Component, toNative } from "vue-facing-decorator";
import { animate } from "animejs";
import "@/less/login.less";

@Component({ components: {} })
class Login extends Vue  {
  user = {
    login: "",
    password: ""
  }

  isLogin = true
  get canLogin() { return false }

  get loading(): boolean {
    return this.$store.getters.loginLoading;
  }
  login(user: { login: string, password: string }): any {
    return this.$store.dispatch("login", user);
  }

  get rules() {
    return {
      login: [
        { type: "email", message: this.$t("app.emailcheck"), trigger: "blur" },
      ],
      password: [
        { required: true, message: this.$t("app.passmiss"), trigger: "blur" },
        { min: 6, max: 32, message: this.$t("app.passcheck"), trigger: "blur" }
      ],
    }
  }

  onSubmit() {
    this.login(this.user);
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

export default toNative(Login);
</script>
