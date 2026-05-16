const { createApp, ref, onMounted } = Vue;

createApp({
  setup() {
    if (!Auth.requireAuth()) return {};

    const el = document.getElementById('app');
    const orderId = el.dataset.orderId;
    const paymentResult = ref(el.dataset.paymentResult || null);

    const order = ref(null);
    const loading = ref(true);
    const paying = ref(false);
    const verifying = ref(false);

    const statusMap = {
      pending: { label: '待付款', cls: 'bg-apricot/20 text-apricot' },
      paid: { label: '已付款', cls: 'bg-sage/20 text-sage' },
      failed: { label: '付款失敗', cls: 'bg-red-100 text-red-600' },
    };

    const paymentMessages = {
      success: { text: '付款成功！感謝您的購買。', cls: 'bg-sage/10 text-sage border border-sage/20' },
      failed: { text: '付款失敗，請重新付款。', cls: 'bg-red-50 text-red-600 border border-red-100' },
      pending: { text: '尚未完成付款，請完成綠界付款或稍後重新確認。', cls: 'bg-apricot/10 text-apricot border border-apricot/20' },
    };

    // 發起付款：取得綠界結帳參數，組 hidden form 後導向綠界結帳頁
    async function goToPayment() {
      if (!order.value || paying.value || verifying.value) return;
      paying.value = true;
      try {
        const res = await apiFetch('/api/orders/' + order.value.id + '/payment', { method: 'POST' });
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = res.data.action;
        Object.entries(res.data.params).forEach(function ([key, value]) {
          const input = document.createElement('input');
          input.type = 'hidden';
          input.name = key;
          input.value = value;
          form.appendChild(input);
        });
        document.body.appendChild(form);
        form.submit();
        // 表單送出後頁面導向綠界，不重設 paying
      } catch (e) {
        Notification.show('無法前往付款，請稍後再試', 'error');
        paying.value = false;
      }
    }

    // 主動查詢綠界並驗證付款結果
    async function verifyPayment() {
      if (!order.value || paying.value || verifying.value) return;
      verifying.value = true;
      try {
        const res = await apiFetch('/api/orders/' + order.value.id + '/payment/verify', { method: 'POST' });
        order.value = res.data;
        if (res.data.status === 'paid') {
          paymentResult.value = 'success';
          Notification.show('付款成功', 'success');
        } else if (res.data.status === 'failed') {
          paymentResult.value = 'failed';
          Notification.show('付款失敗', 'error');
        } else {
          paymentResult.value = 'pending';
          Notification.show(res.message || '尚未完成付款', 'info');
        }
      } catch (e) {
        Notification.show('無法確認付款結果，請稍後再試', 'error');
      } finally {
        verifying.value = false;
      }
    }

    onMounted(async function () {
      try {
        const res = await apiFetch('/api/orders/' + orderId);
        order.value = res.data;
        // 自綠界結帳頁返回（ClientBackURL 帶 ?from=ecpay）時自動查詢一次
        const fromEcpay = new URLSearchParams(window.location.search).get('from') === 'ecpay';
        if (fromEcpay && order.value && order.value.status === 'pending') {
          await verifyPayment();
        }
      } catch (e) {
        Notification.show('載入訂單失敗', 'error');
      } finally {
        loading.value = false;
      }
    });

    return { order, loading, paying, verifying, paymentResult, statusMap, paymentMessages, goToPayment, verifyPayment };
  }
}).mount('#app');
