// ======================================================
// BAAN KRONG NOK - ADMIN DASHBOARD
// ======================================================

const SUPABASE_URL = 'https://acfrebknwxuybroilgqu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_UjWZN8YsBLoBTKsbQ3GZsw_A1X3lSPK';

const PRODUCT_BUCKET = 'product-images 1';
const CUSTOM_IMAGE_BUCKET = 'custom-order-images 1';
const PAYMENT_SLIP_BUCKET = 'payment-slips 1';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let categories = [];
let products = [];
let orders = [];
let customRequests = [];
let currentOrder = null;
let currentCategoryFilter = 'all';
let currentProductImageObjectUrl = null;

const $ = id => document.getElementById(id);

// ======================================================
// HELPERS
// ======================================================

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  })[c]);
}

function formatPrice(value) {
  if (value === null || value === undefined || value === '') {
    return 'ยังไม่กำหนดราคา';
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number.toLocaleString('th-TH', { maximumFractionDigits: 2 }) + ' บาท'
    : 'ยังไม่กำหนดราคา';
}

function formatDate(value) {
  if (!value) return '-';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? '-'
    : date.toLocaleString('th-TH', {
        dateStyle: 'short',
        timeStyle: 'short'
      });
}

function showMessage(message, type = 'success') {
  const box = $('pageMessage');

  if (!box) {
    alert(message);
    return;
  }

  box.textContent = message;
  box.className = type === 'error'
    ? 'message error'
    : 'message success';

  box.style.display = 'block';

  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });

  clearTimeout(showMessage.timer);

  showMessage.timer = setTimeout(() => {
    box.style.display = 'none';
  }, 5000);
}

function bind(id, event, callback) {
  const element = $(id);

  if (element) {
    element.addEventListener(event, callback);
  }
}

function setModalOpen(id, open) {
  const modal = $(id);

  if (!modal) return;

  modal.classList.toggle('show', Boolean(open));
  modal.style.display = open ? 'flex' : 'none';
}

function setButtonBusy(button, busy, busyText, normalText) {
  if (!button) return;

  button.disabled = busy;
  button.textContent = busy ? busyText : normalText;
}

const STATUS_TEXT = {
  pending: 'รอตรวจสอบ',
  awaiting_payment: 'รอชำระเงิน',
  payment_review: 'รอตรวจสอบการชำระเงิน',
  paid: 'ชำระเงินแล้ว',
  processing: 'กำลังดำเนินการ',
  shipped: 'จัดส่งแล้ว',
  completed: 'สำเร็จ',
  cancelled: 'ยกเลิก',
  submitted: 'ส่งหลักฐานแล้ว',
  verified: 'ตรวจสอบแล้ว',
  rejected: 'ปฏิเสธสลิป',
  refunded: 'คืนเงินแล้ว',
  reviewing: 'กำลังพิจารณา',
  quoted: 'เสนอราคาแล้ว',
  accepted: 'ลูกค้ายืนยันแล้ว'
};

function getStatusText(status) {
  return STATUS_TEXT[status] || status || '-';
}

function getFulfillmentText(type) {
  return ({
    preorder: 'พรีออเดอร์',
    ready_stock: 'สินค้าพร้อมส่ง',
    custom: 'สั่งทำพิเศษ'
  })[type] || '-';
}

// ======================================================
// AUTH
// ======================================================

async function checkAdmin() {
  try {
    const {
      data: { session },
      error
    } = await supabaseClient.auth.getSession();

    if (error) throw error;

    if (!session) {
      window.location.replace('admin-login.html');
      return false;
    }

    const { data, error: adminError } =
      await supabaseClient.rpc('is_admin');

    if (adminError) throw adminError;

    if (data !== true) {
      alert('บัญชีนี้ไม่มีสิทธิ์เข้าถึงระบบผู้ดูแล');

      await supabaseClient.auth.signOut();

      window.location.replace('admin-login.html');

      return false;
    }

    return true;

  } catch (error) {
    console.error('Admin check:', error);

    showMessage(
      'ตรวจสอบสิทธิ์ผู้ดูแลไม่สำเร็จ: ' + error.message,
      'error'
    );

    return false;
  }
}

async function logoutAdmin() {
  if (!confirm('ต้องการออกจากระบบหรือไม่?')) return;

  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    showMessage('ออกจากระบบไม่สำเร็จ: ' + error.message, 'error');
    return;
  }

  window.location.replace('admin-login.html');
}

// ======================================================
// CATEGORIES
// ======================================================

async function loadCategories() {
  const { data, error } = await supabaseClient
    .from('categories')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  if (error) throw error;

  categories = data || [];

  if ($('productCategory')) {
    $('productCategory').innerHTML =
      '<option value="">เลือกหมวดหมู่สินค้า</option>' +
      categories.map(category =>
        `<option value="${escapeHTML(category.id)}">${escapeHTML(category.name)}</option>`
      ).join('');
  }

  renderCategoryFilters();
}

function renderCategoryFilters() {
  const select = $('categoryFilter');

  if (!select) return;

  const previousValue = currentCategoryFilter;

  select.innerHTML =
    '<option value="all">ทุกหมวดหมู่</option>' +
    categories.map(category =>
      `<option value="${escapeHTML(category.id)}">${escapeHTML(category.name)}</option>`
    ).join('');

  select.value = previousValue;
}

function filterProducts(categoryId) {
  currentCategoryFilter = categoryId || 'all';
  renderProducts();
}

// ======================================================
// PRODUCTS
// ======================================================

async function loadProducts() {
  const { data, error } = await supabaseClient
    .from('products')
    .select('*, categories(name)')
    .order('created_at', { ascending: false });

  if (error) throw error;

  products = data || [];

  renderProducts();
  updateDashboardStats();
}

function renderProducts() {
  const table = $('productTable');

  if (!table) return;

  const search = ($('productSearch')?.value || '')
    .trim()
    .toLowerCase();

  const rawStatus = $('productStatusFilter')?.value ?? '';
  const status = rawStatus === '' ? 'all' : rawStatus;

  let list = [...products];

  if (currentCategoryFilter !== 'all') {
    list = list.filter(p =>
      String(p.category_id) === String(currentCategoryFilter)
    );
  }

  if (search) {
    list = list.filter(p =>
      [p.name, p.name_en, p.description, p.categories?.name]
        .some(v => String(v || '').toLowerCase().includes(search))
    );
  }

  if (status === 'true' || status === 'active') {
    list = list.filter(p => Boolean(p.is_active));
  }

  if (status === 'false' || status === 'inactive') {
    list = list.filter(p => !p.is_active);
  }

  if (!list.length) {
    table.innerHTML =
      '<tr><td colspan="6" class="empty-note">ไม่พบข้อมูลสินค้า</td></tr>';
    return;
  }

  table.innerHTML = list.map(product => `
    <tr>
      <td>
        ${product.image_url
          ? `<img src="${escapeHTML(product.image_url)}" alt="${escapeHTML(product.name)}" class="product-thumb">`
          : 'ไม่มีรูปภาพ'}
      </td>

      <td>
        <strong>${escapeHTML(product.name)}</strong><br>
        <small>
          ${escapeHTML(getFulfillmentText(product.fulfillment_type))}
          · จำนวน ${Number(product.stock || 0)}
        </small>
      </td>

      <td>${escapeHTML(product.categories?.name || '-')}</td>

      <td>${formatPrice(product.price)}</td>

      <td>
        ${product.is_active
          ? '<span class="status status-active">เปิดขาย</span>'
          : '<span class="status">ปิดขาย</span>'}
      </td>

      <td>
        <button type="button"
          class="btn btn-primary btn-small"
          data-action="edit-product"
          data-id="${escapeHTML(product.id)}">
          แก้ไข
        </button>

        <button type="button"
          class="btn btn-secondary btn-small"
          data-action="toggle-product"
          data-id="${escapeHTML(product.id)}">
          ${product.is_active ? 'ปิดขาย' : 'เปิดขาย'}
        </button>

        <button type="button"
          class="btn btn-danger btn-small"
          data-action="delete-product"
          data-id="${escapeHTML(product.id)}">
          ลบ
        </button>
      </td>
    </tr>
  `).join('');
}

function openProductModal(product = null) {
  const form = $('productForm');

  if (!form) return;

  form.reset();

  $('productId').value = product?.id || '';
  $('productName').value = product?.name || '';
  $('productNameEn').value = product?.name_en || '';
  $('productCategory').value = product?.category_id || '';
  $('productDescription').value = product?.description || '';
  $('productPrice').value = product?.price ?? '';
  $('productStock').value = product?.stock ?? 0;

  $('fulfillmentType').value =
    product?.fulfillment_type || 'preorder';

  $('productionDays').value =
    product?.production_days ?? '';

  $('productActive').checked =
    product ? Boolean(product.is_active) : true;

  if ($('productModalTitle')) {
    $('productModalTitle').textContent =
      product ? 'แก้ไขสินค้า' : 'เพิ่มสินค้าใหม่';
  }

  $('productImage').value = '';

  const preview = $('imagePreview');

  if (preview) {
    if (currentProductImageObjectUrl) {
      URL.revokeObjectURL(currentProductImageObjectUrl);
      currentProductImageObjectUrl = null;
    }

    if (product?.image_url) {
      preview.src = product.image_url;
      preview.style.display = 'block';
    } else {
      preview.removeAttribute('src');
      preview.style.display = 'none';
    }
  }

  setModalOpen('productModal', true);
}

function closeProductModal() {
  setModalOpen('productModal', false);

  if (currentProductImageObjectUrl) {
    URL.revokeObjectURL(currentProductImageObjectUrl);
    currentProductImageObjectUrl = null;
  }
}

async function uploadProductImage(file) {
  if (!file) return null;

  if (!file.type.startsWith('image/')) {
    throw new Error('กรุณาเลือกไฟล์รูปภาพ');
  }

  const extension =
    (file.name.split('.').pop() || 'jpg').toLowerCase();

  const path =
    `product-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;

  const { error } = await supabaseClient.storage
    .from(PRODUCT_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: false
    });

  if (error) throw error;

  const { data } = supabaseClient.storage
    .from(PRODUCT_BUCKET)
    .getPublicUrl(path);

  return data.publicUrl;
}

async function saveProduct(event) {
  event.preventDefault();

  const button = $('saveProductButton');

  setButtonBusy(button, true, 'กำลังบันทึก...', 'บันทึกสินค้า');

  try {
    const id = $('productId').value;

    const old = products.find(p =>
      String(p.id) === String(id)
    );

    const name = $('productName').value.trim();
    const categoryId = $('productCategory').value;
    const priceText = $('productPrice').value.trim();

    const stock = Number($('productStock').value || 0);
    const daysText = $('productionDays').value.trim();

    if (!name || !categoryId) {
      throw new Error('กรุณากรอกชื่อสินค้าและเลือกหมวดหมู่สินค้า');
    }

    const price = priceText === '' ? null : Number(priceText);

    const productionDays =
      daysText === '' ? null : Number(daysText);

    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      throw new Error('ราคาสินค้าไม่ถูกต้อง');
    }

    if (!Number.isFinite(stock) || stock < 0 || !Number.isInteger(stock)) {
      throw new Error('จำนวนสินค้าต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป');
    }

    if (
      productionDays !== null &&
      (!Number.isInteger(productionDays) || productionDays < 1)
    ) {
      throw new Error('ระยะเวลาผลิตต้องเป็นจำนวนวันตั้งแต่ 1 วันขึ้นไป');
    }

    const file = $('productImage').files?.[0];

    const imageUrl = file
      ? await uploadProductImage(file)
      : (old?.image_url || null);

    const payload = {
      name,
      name_en: $('productNameEn').value.trim() || null,
      category_id: Number(categoryId),
      description: $('productDescription').value.trim() || null,
      price,
      stock,
      fulfillment_type: $('fulfillmentType').value,
      production_days: productionDays,
      image_url: imageUrl,
      is_active: $('productActive').checked,
      updated_at: new Date().toISOString()
    };

    const result = id
      ? await supabaseClient.from('products').update(payload).eq('id', id)
      : await supabaseClient.from('products').insert(payload);

    if (result.error) throw result.error;

    closeProductModal();

    await loadProducts();

    showMessage('บันทึกข้อมูลสินค้าเรียบร้อยแล้ว');

  } catch (error) {
    console.error('Save product:', error);

    showMessage(
      'บันทึกสินค้าไม่สำเร็จ: ' + error.message,
      'error'
    );

  } finally {
    setButtonBusy(button, false, 'กำลังบันทึก...', 'บันทึกสินค้า');
  }
}

async function toggleProduct(id) {
  const product = products.find(p =>
    String(p.id) === String(id)
  );

  if (!product) return;

  const { error } = await supabaseClient
    .from('products')
    .update({
      is_active: !product.is_active,
      updated_at: new Date().toISOString()
    })
    .eq('id', id);

  if (error) {
    showMessage(
      'เปลี่ยนสถานะสินค้าไม่สำเร็จ: ' + error.message,
      'error'
    );
    return;
  }

  await loadProducts();

  showMessage(
    product.is_active
      ? 'ปิดการขายสินค้าแล้ว'
      : 'เปิดขายสินค้าแล้ว'
  );
}

async function deleteProduct(id) {
  if (!confirm('ต้องการลบสินค้านี้หรือไม่?')) return;

  const { error } = await supabaseClient
    .from('products')
    .delete()
    .eq('id', id);

  if (error) {
    showMessage('ลบสินค้าไม่สำเร็จ: ' + error.message, 'error');
    return;
  }

  await loadProducts();

  showMessage('ลบสินค้าเรียบร้อยแล้ว');
}

// ======================================================
// ORDERS
// ======================================================

async function loadOrders() {
  const { data, error } = await supabaseClient
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;

  orders = data || [];

  renderOrders();
  updateDashboardStats();
}

function renderOrders() {
  const table = $('orderTable');

  if (!table) return;

  const search = ($('orderSearch')?.value || '')
    .trim()
    .toLowerCase();

  const rawStatus = $('orderStatusFilter')?.value ?? '';
  const status = rawStatus === '' ? 'all' : rawStatus;

  let list = [...orders];

  if (search) {
    list = list.filter(o =>
      [o.order_number, o.customer_name, o.phone, o.email]
        .some(v => String(v || '').toLowerCase().includes(search))
    );
  }

  if (status !== 'all') {
    list = list.filter(o => o.order_status === status);
  }

  if (!list.length) {
    table.innerHTML =
      '<tr><td colspan="5" class="empty-note">ไม่พบคำสั่งซื้อ</td></tr>';
    return;
  }

  table.innerHTML = list.map(order => `
    <tr>
      <td>${escapeHTML(order.order_number || '-')}</td>

      <td>
        ${escapeHTML(order.customer_name || '-')}<br>
        <small>${escapeHTML(order.phone || '-')}</small>
      </td>

      <td>${formatPrice(order.total_amount)}</td>

      <td>${formatDate(order.created_at)}</td>

      <td>
        <span class="status">
          ${escapeHTML(getStatusText(order.order_status))}
        </span><br>

        <button type="button"
          class="btn btn-primary btn-small"
          data-action="view-order"
          data-id="${escapeHTML(order.id)}">
          ดูรายละเอียด
        </button>
      </td>
    </tr>
  `).join('');
}
// ======================================================
// ORDER MODAL + SHIPPING CONTROLS
// ======================================================

function createOrderModal() {
  if ($('orderDetailModal')) return;

  const modal = document.createElement('div');

  modal.id = 'orderDetailModal';
  modal.className = 'modal';

  modal.innerHTML = `
    <div class="modal-content">

      <div class="modal-header">
        <h3>รายละเอียดคำสั่งซื้อ</h3>
        <button type="button"
          class="close-modal"
          id="closeOrderModalButton">×</button>
      </div>

      <div id="orderDetailContent">
        กำลังโหลดข้อมูล...
      </div>

      <div id="paymentSlipSection"
        class="detail-box"
        style="margin-top:18px">

        <h3>หลักฐานการชำระเงิน</h3>
        <p>กำลังโหลดข้อมูล...</p>

      </div>

      <hr style="margin:18px 0">

      <h3>กำหนดค่าจัดส่งและยอดชำระ</h3>

      <div class="form-group">
        <label for="orderShippingFee">ค่าจัดส่ง (บาท)</label>
        <input id="orderShippingFee"
          type="number"
          min="0"
          step="0.01"
          value="0">
      </div>

      <div class="detail-box">
        <p>
          ยอดสินค้า:
          <strong id="orderSubtotalPreview">0 บาท</strong>
        </p>

        <p>
          ค่าจัดส่ง:
          <strong id="orderShippingPreview">0 บาท</strong>
        </p>

        <h3>
          ยอดสุทธิ:
          <strong id="orderTotalPreview">0 บาท</strong>
        </h3>
      </div>

      <button type="button"
        class="btn btn-primary"
        id="confirmOrderPaymentButton">
        ยืนยันยอดและแจ้งชำระเงิน
      </button>

      <hr style="margin:18px 0">

      <h3>การจัดส่งสินค้า</h3>

      <div id="shippingCurrentInfo" class="detail-box">
        ยังไม่มีข้อมูลการจัดส่ง
      </div>

      <div class="form-group">
        <label for="shippingCompany">บริษัทขนส่ง *</label>
        <input id="shippingCompany"
          type="text"
          maxlength="120"
          placeholder="เช่น ไปรษณีย์ไทย, Flash Express, Kerry">
      </div>

      <div class="form-group">
        <label for="trackingNumber">เลขพัสดุ *</label>
        <input id="trackingNumber"
          type="text"
          maxlength="120"
          placeholder="กรอกเลขติดตามพัสดุ">
      </div>

      <button type="button"
        class="btn btn-primary"
        id="saveShipmentButton">
        บันทึกข้อมูลจัดส่งและเปลี่ยนสถานะเป็นจัดส่งแล้ว
      </button>

      <hr style="margin:18px 0">

      <label for="orderStatusSelect">สถานะคำสั่งซื้อ</label>

      <select id="orderStatusSelect">
        <option value="pending">รอตรวจสอบ</option>
        <option value="awaiting_payment">รอชำระเงิน</option>
        <option value="payment_review">รอตรวจสอบการชำระเงิน</option>
        <option value="paid">ชำระเงินแล้ว</option>
        <option value="processing">กำลังดำเนินการ</option>
        <option value="shipped">จัดส่งแล้ว</option>
        <option value="completed">สำเร็จ</option>
        <option value="cancelled">ยกเลิก</option>
      </select>

      <label for="orderAdminNote"
        style="display:block;margin-top:12px">
        หมายเหตุสำหรับผู้ดูแล
      </label>

      <textarea id="orderAdminNote" rows="3"></textarea>

      <div class="notice"
        style="margin-top:12px;padding:10px;background:#fff7e6;border-radius:8px">

        การเปลี่ยนเป็น “ชำระเงินแล้ว” ต้องอนุมัติจากส่วนหลักฐานการชำระเงินเท่านั้น

        การจัดส่งต้องบันทึกบริษัทขนส่งและเลขพัสดุผ่านปุ่มบันทึกข้อมูลจัดส่ง

      </div>

      <div class="modal-actions">
        <button type="button"
          class="btn btn-secondary"
          id="cancelOrderButton">
          ปิด
        </button>

        <button type="button"
          class="btn btn-primary"
          id="saveOrderButton">
          บันทึกสถานะ
        </button>
      </div>

    </div>
  `;

  document.body.appendChild(modal);

  bind('closeOrderModalButton', 'click', closeOrderModal);
  bind('cancelOrderButton', 'click', closeOrderModal);
  bind('saveOrderButton', 'click', saveOrderStatus);
  bind('confirmOrderPaymentButton', 'click', confirmOrderForPayment);
  bind('saveShipmentButton', 'click', saveShipment);
  bind('orderShippingFee', 'input', updateOrderTotalPreview);
  bind('paymentSlipSection', 'click', handlePaymentSlipAction);

  modal.addEventListener('click', event => {
    if (event.target === modal) {
      closeOrderModal();
    }
  });
}

function closeOrderModal() {
  setModalOpen('orderDetailModal', false);
  currentOrder = null;
}

function formatAddress(address) {
  if (!address) return '-';

  if (typeof address === 'string') {
    return escapeHTML(address);
  }

  if (typeof address !== 'object') return '-';

  return [
    address.full_name,
    address.address,
    address.address_line,
    address.subdistrict,
    address.district,
    address.province,
    address.postcode,
    address.phone
  ].filter(Boolean).map(escapeHTML).join(' ');
}

function renderShippingInfo(order) {
  const area = $('shippingCurrentInfo');

  if (!area) return;

  area.innerHTML = `
    <p>
      <strong>บริษัทขนส่ง:</strong>
      ${escapeHTML(order.shipping_company || '-')}
    </p>

    <p>
      <strong>เลขพัสดุ:</strong>
      ${escapeHTML(order.tracking_number || '-')}
    </p>

    <p>
      <strong>วันที่จัดส่ง:</strong>
      ${formatDate(order.shipped_at)}
    </p>

    <p>
      <strong>วันที่สำเร็จ:</strong>
      ${formatDate(order.completed_at)}
    </p>
  `;
}

async function viewOrder(id) {
  createOrderModal();

  const order = orders.find(item =>
    String(item.id) === String(id)
  );

  if (!order) {
    showMessage('ไม่พบคำสั่งซื้อ', 'error');
    return;
  }

  currentOrder = order;

  setModalOpen('orderDetailModal', true);

  $('orderStatusSelect').value =
    order.order_status || 'pending';

  $('orderAdminNote').value =
    order.admin_note || '';

  $('orderShippingFee').value =
    Number(order.shipping_fee || 0);

  $('shippingCompany').value =
    order.shipping_company || '';

  $('trackingNumber').value =
    order.tracking_number || '';

  updateOrderTotalPreview();
  renderShippingInfo(order);

  $('confirmOrderPaymentButton').disabled =
    !['pending', 'awaiting_payment'].includes(order.order_status);

  $('saveShipmentButton').disabled =
    order.order_status !== 'processing';

  $('orderDetailContent').innerHTML =
    'กำลังโหลดรายการสินค้า...';

  $('paymentSlipSection').innerHTML =
    '<h3>หลักฐานการชำระเงิน</h3><p>กำลังโหลดข้อมูล...</p>';

  const { data: items, error } = await supabaseClient
    .from('order_items')
    .select('*')
    .eq('order_id', order.id);

  if (error) {
    $('orderDetailContent').innerHTML =
      'โหลดรายการสินค้าไม่สำเร็จ: ' + escapeHTML(error.message);
    return;
  }

  const itemRows = (items || []).map(item => `
    <div class="order-item"
      style="display:flex;align-items:center;gap:12px;margin:10px 0">

      ${item.product_image
        ? `<img src="${escapeHTML(item.product_image)}"
          alt="${escapeHTML(item.product_name || 'สินค้า')}"
          style="width:70px;height:70px;object-fit:cover;border-radius:8px">`
        : ''}

      <div style="flex:1">
        <strong>${escapeHTML(item.product_name || '-')}</strong><br>

        <small>
          จำนวน ${Number(item.quantity || 0)}
          · ราคาต่อชิ้น ${formatPrice(item.unit_price)}
        </small>
      </div>

      <strong>${formatPrice(item.subtotal)}</strong>
    </div>
  `).join('');

  $('orderDetailContent').innerHTML = `
    <div class="detail-box"
      style="padding:12px;background:#f7faf8;border-radius:8px">

      <p>
        <strong>เลขคำสั่งซื้อ:</strong>
        ${escapeHTML(order.order_number || '-')}
      </p>

      <p>
        <strong>ชื่อลูกค้า:</strong>
        ${escapeHTML(order.customer_name || '-')}
      </p>

      <p>
        <strong>เบอร์โทรศัพท์:</strong>
        ${escapeHTML(order.phone || '-')}
      </p>

      <p>
        <strong>อีเมล:</strong>
        ${escapeHTML(order.email || '-')}
      </p>

      <p>
        <strong>ที่อยู่จัดส่ง:</strong>
        ${formatAddress(order.shipping_address)}
      </p>

      <p>
        <strong>วันที่สั่งซื้อ:</strong>
        ${formatDate(order.created_at)}
      </p>

      <p>
        <strong>สถานะ:</strong>
        ${escapeHTML(getStatusText(order.order_status))}
      </p>

    </div>

    <h3 style="margin-top:16px">รายการสินค้า</h3>

    ${itemRows || '<p>ไม่มีรายการสินค้า</p>'}

    <div class="detail-box"
      style="padding:12px;background:#f7faf8;border-radius:8px;margin-top:12px">

      <p>
        ยอดสินค้า:
        <strong>${formatPrice(order.subtotal)}</strong>
      </p>

      <p>
        ค่าจัดส่ง:
        <strong>${formatPrice(order.shipping_fee)}</strong>
      </p>

      <h3>ยอดรวม: ${formatPrice(order.total_amount)}</h3>

    </div>

    <p style="margin-top:12px">
      <strong>หมายเหตุจากลูกค้า:</strong>
      ${escapeHTML(order.customer_note || '-')}
    </p>
  `;

  await loadPaymentSlip(order.id);
}

// ======================================================
// PAYMENT SLIP
// ======================================================

async function loadPaymentSlip(orderId) {
  const area = $('paymentSlipSection');

  if (!area) return;

  area.innerHTML =
    '<h3>หลักฐานการชำระเงิน</h3><p>กำลังโหลดข้อมูล...</p>';

  try {
    const { data, error } = await supabaseClient
      .from('payments')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) throw error;

    const payment = data?.[0];

    if (!payment) {
      area.innerHTML =
        '<h3>หลักฐานการชำระเงิน</h3><p>ยังไม่มีข้อมูลการชำระเงินจากลูกค้า</p>';
      return;
    }

    let slipHTML = '<p>ไม่มีไฟล์สลิปแนบ</p>';

    if (payment.slip_image_url) {
      const { data: signed, error: signedError } =
        await supabaseClient.storage
          .from(PAYMENT_SLIP_BUCKET)
          .createSignedUrl(payment.slip_image_url, 3600);

      if (signedError) throw signedError;

      slipHTML = `
        <a href="${escapeHTML(signed.signedUrl)}"
          target="_blank"
          rel="noopener noreferrer">

          <img src="${escapeHTML(signed.signedUrl)}"
            alt="หลักฐานการชำระเงิน"
            style="display:block;max-width:100%;width:320px;max-height:420px;object-fit:contain;border:1px solid #ddd;border-radius:10px;margin-top:10px">
        </a>

        <p>
          <a href="${escapeHTML(signed.signedUrl)}"
            target="_blank"
            rel="noopener noreferrer">
            เปิดดูภาพสลิปขนาดเต็ม
          </a>
        </p>
      `;
    }

    area.innerHTML = `
      <h3>หลักฐานการชำระเงิน</h3>

      <p>
        <strong>ยอดที่ลูกค้าแจ้งชำระ:</strong>
        ${formatPrice(payment.amount)}
      </p>

      <p>
        <strong>สถานะการชำระ:</strong>
        ${escapeHTML(getStatusText(payment.payment_status))}
      </p>

      <p>
        <strong>วันที่ส่งหลักฐาน:</strong>
        ${formatDate(payment.created_at)}
      </p>

      ${slipHTML}

      <p>
        <strong>หมายเหตุ:</strong>
        ${escapeHTML(payment.admin_note || '-')}
      </p>

      ${
        ['pending', 'submitted'].includes(payment.payment_status)
          ? `
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:15px">

              <button type="button"
                class="btn btn-primary"
                data-action="approve-payment"
                data-payment-id="${escapeHTML(payment.id)}">
                อนุมัติการชำระเงิน
              </button>

              <button type="button"
                class="btn btn-danger"
                data-action="reject-payment"
                data-payment-id="${escapeHTML(payment.id)}">
                ปฏิเสธสลิป
              </button>

            </div>
          `
          : ''
      }
    `;

  } catch (error) {
    console.error('Load payment slip:', error);

    area.innerHTML = `
      <h3>หลักฐานการชำระเงิน</h3>
      <p style="color:#b84b4b">
        โหลดข้อมูลสลิปไม่สำเร็จ: ${escapeHTML(error.message)}
      </p>
    `;
  }
}

async function handlePaymentSlipAction(event) {
  const button = event.target.closest('button[data-action]');

  if (!button || !currentOrder) return;

  const action = button.dataset.action;
  const paymentId = button.dataset.paymentId;

  if (!paymentId) return;

  if (action === 'approve-payment') {
    await reviewPayment(paymentId, currentOrder.id, 'verified');
  }

  if (action === 'reject-payment') {
    await reviewPayment(paymentId, currentOrder.id, 'rejected');
  }
}

async function reviewPayment(paymentId, orderId, decision) {
  const approve = decision === 'verified';

  if (!confirm(
    `ต้องการ${approve ? 'อนุมัติการชำระเงิน' : 'ปฏิเสธหลักฐานการชำระเงิน'}หรือไม่?\n\nกรุณาตรวจสอบยอดเงินและหลักฐานก่อนดำเนินการ`
  )) {
    return;
  }

  let note = prompt(
    approve
      ? 'หมายเหตุสำหรับรายการชำระเงิน (ไม่บังคับ)'
      : 'กรุณาระบุเหตุผลที่ปฏิเสธสลิป'
  );

  if (note === null) return;

  note = note.trim();

  if (!approve && !note) {
    showMessage('กรุณาระบุเหตุผลในการปฏิเสธสลิป', 'error');
    return;
  }

  const area = $('paymentSlipSection');

  if (area) {
    area.style.opacity = '0.6';
    area.style.pointerEvents = 'none';
  }

  try {
    const { error } = await supabaseClient.rpc(
      'review_public_payment',
      {
        p_payment_id: Number(paymentId),
        p_decision: decision,
        p_admin_note: note || null
      }
    );

    if (error) throw error;

    await loadOrders();

    const updatedOrder = orders.find(o =>
      String(o.id) === String(orderId)
    );

    if (updatedOrder) {
      currentOrder = updatedOrder;

      $('orderStatusSelect').value =
        updatedOrder.order_status || 'pending';

      $('orderAdminNote').value =
        updatedOrder.admin_note || '';

      $('saveShipmentButton').disabled =
        updatedOrder.order_status !== 'processing';

      $('confirmOrderPaymentButton').disabled =
        !['pending', 'awaiting_payment'].includes(
          updatedOrder.order_status
        );

      renderShippingInfo(updatedOrder);
    }

    await loadPaymentSlip(orderId);

    showMessage(
      approve
        ? 'อนุมัติการชำระเงินเรียบร้อยแล้ว'
        : 'ปฏิเสธสลิปเรียบร้อยแล้ว'
    );

  } catch (error) {
    console.error('Review payment:', error);

    showMessage(
      'ตรวจสอบการชำระเงินไม่สำเร็จ: ' + error.message,
      'error'
    );

    await loadPaymentSlip(orderId);

  } finally {
    if (area) {
      area.style.opacity = '1';
      area.style.pointerEvents = 'auto';
    }
  }
}
// ======================================================
// ORDER TOTAL + PAYMENT REQUEST
// ======================================================

function updateOrderTotalPreview() {
  if (!currentOrder) return;

  const subtotal = Number(currentOrder.subtotal || 0);

  const shippingFee =
    Number($('orderShippingFee')?.value || 0);

  const total = subtotal + shippingFee;

  $('orderSubtotalPreview').textContent =
    formatPrice(subtotal);

  $('orderShippingPreview').textContent =
    formatPrice(shippingFee);

  $('orderTotalPreview').textContent =
    formatPrice(total);
}

async function confirmOrderForPayment() {
  if (!currentOrder) return;

  if (!['pending', 'awaiting_payment'].includes(
    currentOrder.order_status
  )) {
    showMessage(
      'คำสั่งซื้อนี้ไม่อยู่ในขั้นตอนกำหนดยอดชำระเงิน',
      'error'
    );
    return;
  }

  const button = $('confirmOrderPaymentButton');

  const orderId = currentOrder.id;
  const orderNumber = currentOrder.order_number;

  const subtotal = Number(currentOrder.subtotal || 0);

  const shippingFee =
    Number($('orderShippingFee').value);

  if (!Number.isFinite(shippingFee) || shippingFee < 0) {
    showMessage('กรุณากรอกค่าจัดส่งให้ถูกต้อง', 'error');
    return;
  }

  const totalAmount = subtotal + shippingFee;

  if (!Number.isFinite(totalAmount) || totalAmount < 0) {
    showMessage('ยอดรวมไม่ถูกต้อง', 'error');
    return;
  }

  if (!confirm(
    `ยืนยันยอดคำสั่งซื้อ ${orderNumber}\n\nยอดสินค้า: ${formatPrice(subtotal)}\nค่าจัดส่ง: ${formatPrice(shippingFee)}\nยอดสุทธิ: ${formatPrice(totalAmount)}\n\nต้องการเปลี่ยนสถานะเป็นรอชำระเงินหรือไม่?`
  )) {
    return;
  }

  setButtonBusy(
    button,
    true,
    'กำลังบันทึก...',
    'ยืนยันยอดและแจ้งชำระเงิน'
  );

  try {
    const { error } = await supabaseClient
      .from('orders')
      .update({
        shipping_fee: shippingFee,
        total_amount: totalAmount,
        order_status: 'awaiting_payment',
        admin_note: $('orderAdminNote').value.trim() || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', orderId);

    if (error) throw error;

    closeOrderModal();

    await loadOrders();

    showMessage(
      `ยืนยันยอดคำสั่งซื้อ ${orderNumber} แล้ว และเปลี่ยนสถานะเป็นรอชำระเงิน`
    );

  } catch (error) {
    console.error('Confirm order:', error);

    showMessage(
      'ยืนยันยอดไม่สำเร็จ: ' + error.message,
      'error'
    );

  } finally {
    setButtonBusy(
      button,
      false,
      'กำลังบันทึก...',
      'ยืนยันยอดและแจ้งชำระเงิน'
    );
  }
}

// ======================================================
// ORDER STATUS TRANSITIONS
// ======================================================

async function saveOrderStatus() {
  if (!currentOrder) return;

  const status = $('orderStatusSelect').value;
  const adminNote = $('orderAdminNote').value.trim();
  const oldStatus = currentOrder.order_status;

  if (status === oldStatus) {
    showMessage('สถานะคำสั่งซื้อไม่มีการเปลี่ยนแปลง');
    return;
  }

  if (status === 'paid') {
    $('orderStatusSelect').value = oldStatus;

    showMessage(
      'กรุณาอนุมัติจากส่วนหลักฐานการชำระเงินเท่านั้น',
      'error'
    );

    return;
  }

  if (status === 'shipped') {
    $('orderStatusSelect').value = oldStatus;

    showMessage(
      'กรุณากรอกบริษัทขนส่งและเลขพัสดุ แล้วใช้ปุ่มบันทึกข้อมูลจัดส่ง',
      'error'
    );

    return;
  }

  const allowed = {
    pending: ['awaiting_payment', 'cancelled'],
    awaiting_payment: ['payment_review', 'cancelled'],
    payment_review: ['awaiting_payment', 'cancelled'],
    paid: ['processing'],
    processing: [],
    shipped: ['completed'],
    completed: [],
    cancelled: []
  };

  if (!(allowed[oldStatus] || []).includes(status)) {
    $('orderStatusSelect').value = oldStatus;

    showMessage(
      'ไม่สามารถเปลี่ยนสถานะจากขั้นตอนนี้ได้ กรุณาดำเนินการตามลำดับ',
      'error'
    );

    return;
  }

  if (status === 'completed' && oldStatus !== 'shipped') {
    $('orderStatusSelect').value = oldStatus;

    showMessage(
      'ต้องบันทึกการจัดส่งก่อนจึงจะเปลี่ยนเป็นสำเร็จได้',
      'error'
    );

    return;
  }

  if (!confirm(
    `ยืนยันเปลี่ยนสถานะจาก "${getStatusText(oldStatus)}" เป็น "${getStatusText(status)}" หรือไม่?`
  )) {
    $('orderStatusSelect').value = oldStatus;
    return;
  }

  const button = $('saveOrderButton');

  setButtonBusy(button, true, 'กำลังบันทึก...', 'บันทึกสถานะ');

  try {
    const payload = {
      order_status: status,
      admin_note: adminNote || null,
      updated_at: new Date().toISOString()
    };

    if (status === 'completed') {
      payload.completed_at = new Date().toISOString();
    }

    const { error } = await supabaseClient
      .from('orders')
      .update(payload)
      .eq('id', currentOrder.id);

    if (error) throw error;

    closeOrderModal();

    await loadOrders();

    showMessage('บันทึกสถานะคำสั่งซื้อเรียบร้อยแล้ว');

  } catch (error) {
    console.error('Save order:', error);

    showMessage(
      'บันทึกสถานะไม่สำเร็จ: ' + error.message,
      'error'
    );

  } finally {
    setButtonBusy(button, false, 'กำลังบันทึก...', 'บันทึกสถานะ');
  }
}

// ======================================================
// SAVE SHIPMENT
// ======================================================

async function saveShipment() {
  if (!currentOrder) return;

  if (currentOrder.order_status !== 'processing') {
    showMessage(
      'สามารถบันทึกข้อมูลจัดส่งได้เมื่อสถานะเป็นกำลังดำเนินการเท่านั้น',
      'error'
    );
    return;
  }

  const company = $('shippingCompany').value.trim();
  const tracking = $('trackingNumber').value.trim();

  if (!company || !tracking) {
    showMessage(
      'กรุณากรอกบริษัทขนส่งและเลขพัสดุให้ครบถ้วน',
      'error'
    );
    return;
  }

  if (!confirm(
    `ยืนยันบันทึกการจัดส่งคำสั่งซื้อ ${currentOrder.order_number || ''}\nบริษัทขนส่ง: ${company}\nเลขพัสดุ: ${tracking}\n\nระบบจะเปลี่ยนสถานะเป็นจัดส่งแล้ว`
  )) {
    return;
  }

  const button = $('saveShipmentButton');

  setButtonBusy(
    button,
    true,
    'กำลังบันทึก...',
    'บันทึกข้อมูลจัดส่งและเปลี่ยนสถานะเป็นจัดส่งแล้ว'
  );

  try {
    const shippedAt = new Date().toISOString();

    const { error } = await supabaseClient
      .from('orders')
      .update({
        shipping_company: company,
        tracking_number: tracking,
        shipped_at: shippedAt,
        order_status: 'shipped',
        updated_at: shippedAt
      })
      .eq('id', currentOrder.id)
      .eq('order_status', 'processing');

    if (error) throw error;

    const {
      data,
      error: refreshError
    } = await supabaseClient
      .from('orders')
      .select('*')
      .eq('id', currentOrder.id)
      .maybeSingle();

    if (refreshError) throw refreshError;

    if (!data) {
      throw new Error(
        'ไม่พบคำสั่งซื้อหลังบันทึก กรุณาโหลดหน้าใหม่'
      );
    }

    currentOrder = data;

    await loadOrders();

    renderShippingInfo(data);

    $('orderStatusSelect').value = data.order_status;

    $('saveShipmentButton').disabled = true;

    $('shippingCompany').value =
      data.shipping_company || company;

    $('trackingNumber').value =
      data.tracking_number || tracking;

    showMessage(
      'บันทึกข้อมูลจัดส่งเรียบร้อยแล้ว และเปลี่ยนสถานะเป็นจัดส่งแล้ว'
    );

  } catch (error) {
    console.error('Save shipment:', error);

    showMessage(
      'บันทึกข้อมูลจัดส่งไม่สำเร็จ: ' + error.message,
      'error'
    );

  } finally {
    setButtonBusy(
      button,
      false,
      'กำลังบันทึก...',
      'บันทึกข้อมูลจัดส่งและเปลี่ยนสถานะเป็นจัดส่งแล้ว'
    );
  }
}

// ======================================================
// CUSTOM REQUESTS
// ======================================================

async function loadCustomRequests() {
  const { data, error } = await supabaseClient
    .from('custom_order_requests')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;

  customRequests = data || [];

  renderCustomRequests();
  updateDashboardStats();
}

function renderCustomRequests() {
  const table = $('customRequestTable');

  if (!table) return;

  const search = ($('customRequestSearch')?.value || '')
    .trim()
    .toLowerCase();

  const rawStatus = $('customRequestStatusFilter')?.value ?? '';
  const status = rawStatus === '' ? 'all' : rawStatus;

  let list = [...customRequests];

  if (search) {
    list = list.filter(r =>
      [r.request_number, r.customer_name, r.phone, r.product_type]
        .some(v => String(v || '').toLowerCase().includes(search))
    );
  }

  if (status !== 'all') {
    list = list.filter(r => r.status === status);
  }

  if (!list.length) {
    table.innerHTML =
      '<tr><td colspan="6" class="empty-note">ไม่พบคำขอสั่งทำพิเศษ</td></tr>';
    return;
  }

  table.innerHTML = list.map(request => `
    <tr>
      <td>${escapeHTML(request.request_number || '-')}</td>
      <td>${escapeHTML(request.customer_name || '-')}</td>
      <td>${escapeHTML(request.product_type || '-')}</td>
      <td>${Number(request.quantity || 0)}</td>
      <td>
        <span class="status">
          ${escapeHTML(getStatusText(request.status))}
        </span>
      </td>
      <td>
        <button type="button"
          class="btn btn-primary btn-small"
          data-action="view-custom"
          data-id="${escapeHTML(request.id)}">
          รายละเอียด
        </button>
      </td>
    </tr>
  `).join('');
}

async function viewCustomRequest(id) {
  const request = customRequests.find(item =>
    String(item.id) === String(id)
  );

  if (!request) {
    showMessage('ไม่พบคำขอสั่งทำ', 'error');
    return;
  }

  $('customRequestId').value = request.id;

  $('customQuotedPrice').value =
    request.quoted_price ?? '';

  $('customRequestStatus').value =
    request.status || 'pending';

  $('customAdminNote').value =
    request.admin_note || '';

  $('customRequestDetails').innerHTML = `
    <p>
      <strong>เลขที่คำขอ:</strong>
      ${escapeHTML(request.request_number || '-')}
    </p>

    <p>
      <strong>ชื่อลูกค้า:</strong>
      ${escapeHTML(request.customer_name || '-')}
    </p>

    <p>
      <strong>เบอร์โทร:</strong>
      ${escapeHTML(request.phone || '-')}
    </p>

    <p>
      <strong>อีเมล:</strong>
      ${escapeHTML(request.email || '-')}
    </p>

    <p>
      <strong>ช่องทางติดต่อ:</strong>
      ${escapeHTML(request.contact_channel || '-')}
    </p>

    <p>
      <strong>ประเภทงาน:</strong>
      ${escapeHTML(request.product_type || '-')}
    </p>

    <p>
      <strong>ขนาด:</strong>
      ${escapeHTML(request.dimensions || '-')}
    </p>

    <p>
      <strong>รูปทรง:</strong>
      ${escapeHTML(request.shape || '-')}
    </p>

    <p>
      <strong>ลวดลาย:</strong>
      ${escapeHTML(request.pattern || '-')}
    </p>

    <p>
      <strong>จำนวน:</strong>
      ${Number(request.quantity || 0)}
    </p>

    <p>
      <strong>รายละเอียด:</strong>
      ${escapeHTML(request.description || '-')}
    </p>

    <div id="customReferenceImageArea">
      กำลังโหลดรูปภาพอ้างอิง...
    </div>
  `;

  setModalOpen('customRequestModal', true);

  await loadCustomRequestImages(request.id);
}

async function loadCustomRequestImages(requestId) {
  const area = $('customReferenceImageArea');

  if (!area) return;

  area.textContent = 'กำลังโหลดรูปภาพอ้างอิง...';

  try {
    const { data, error } = await supabaseClient
      .from('custom_request_images')
      .select('id, request_id, image_url, file_name')
      .eq('request_id', requestId);

    if (error) throw error;

    if (!data?.length) {
      area.textContent = 'ไม่มีรูปภาพอ้างอิง';
      return;
    }

    const results = await Promise.all(
      data.map(async image => {
        const { data: signed, error: signedError } =
          await supabaseClient.storage
            .from(CUSTOM_IMAGE_BUCKET)
            .createSignedUrl(image.image_url, 3600);

        if (signedError) {
          console.error('Signed image:', signedError);
          return null;
        }

        return {
          url: signed.signedUrl,
          name: image.file_name
        };
      })
    );

    const validImages = results.filter(Boolean);

    if (!validImages.length) {
      area.textContent = 'ไม่สามารถเปิดรูปภาพอ้างอิงได้';
      return;
    }

    area.innerHTML = `
      <h3 style="margin:15px 0 8px">
        รูปภาพอ้างอิงจากลูกค้า
      </h3>

      <div style="display:flex;flex-wrap:wrap;gap:12px">

        ${validImages.map(image => `
          <div>
            <a href="${escapeHTML(image.url)}"
              target="_blank"
              rel="noopener noreferrer">

              <img src="${escapeHTML(image.url)}"
                alt="รูปอ้างอิง"
                style="width:120px;height:120px;object-fit:cover;border-radius:8px">
            </a>

            <br>
            <small>${escapeHTML(image.name || '')}</small>
          </div>
        `).join('')}

      </div>
    `;

  } catch (error) {
    console.error('Custom images:', error);

    area.textContent =
      'ยังไม่สามารถโหลดรูปภาพอ้างอิงได้';
  }
}

async function saveCustomRequest(event) {
  event.preventDefault();

  const id = $('customRequestId').value;

  if (!id) {
    showMessage('ไม่พบข้อมูลคำขอสั่งทำ', 'error');
    return;
  }

  const priceText = $('customQuotedPrice').value.trim();

  const quotedPrice =
    priceText === '' ? null : Number(priceText);

  if (
    quotedPrice !== null &&
    (!Number.isFinite(quotedPrice) || quotedPrice < 0)
  ) {
    showMessage('ราคาที่เสนอไม่ถูกต้อง', 'error');
    return;
  }

  const button = $('saveCustomRequestButton');

  setButtonBusy(button, true, 'กำลังบันทึก...', 'บันทึกข้อมูล');

  try {
    const { error } = await supabaseClient
      .from('custom_order_requests')
      .update({
        quoted_price: quotedPrice,
        status: $('customRequestStatus').value,
        admin_note: $('customAdminNote').value.trim() || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) throw error;

    closeCustomRequestModal();

    await loadCustomRequests();

    showMessage('บันทึกคำขอสั่งทำเรียบร้อยแล้ว');

  } catch (error) {
    console.error('Save custom request:', error);

    showMessage(
      'บันทึกคำขอไม่สำเร็จ: ' + error.message,
      'error'
    );

  } finally {
    setButtonBusy(button, false, 'กำลังบันทึก...', 'บันทึกข้อมูล');
  }
}

function closeCustomRequestModal() {
  setModalOpen('customRequestModal', false);
}

// ======================================================
// DASHBOARD COUNTS
// ======================================================

function updateDashboardStats() {
  if ($('productCount')) {
    $('productCount').textContent = products.length;
  }

  if ($('activeProductCount')) {
    $('activeProductCount').textContent =
      products.filter(p => p.is_active).length;
  }

  if ($('orderCount')) {
    $('orderCount').textContent = orders.length;
  }

  if ($('pendingOrderCount')) {
    $('pendingOrderCount').textContent =
      orders.filter(o =>
        ['pending', 'awaiting_payment', 'payment_review']
          .includes(o.order_status)
      ).length;
  }
}

// ======================================================
// EVENT LISTENERS
// ======================================================

function setupEventListeners() {
  bind('addProductButton', 'click', () => openProductModal());
  bind('closeProductButton', 'click', closeProductModal);
  bind('cancelButton', 'click', closeProductModal);
  bind('productForm', 'submit', saveProduct);
  bind('logoutButton', 'click', logoutAdmin);

  bind('productImage', 'change', event => {
    const file = event.target.files?.[0];

    const preview = $('imagePreview');

    if (!preview) return;

    if (currentProductImageObjectUrl) {
      URL.revokeObjectURL(currentProductImageObjectUrl);
      currentProductImageObjectUrl = null;
    }

    if (file) {
      currentProductImageObjectUrl =
        URL.createObjectURL(file);

      preview.src = currentProductImageObjectUrl;
      preview.style.display = 'block';

    } else {
      preview.removeAttribute('src');
      preview.style.display = 'none';
    }
  });

  bind('closeCustomRequestButton', 'click', closeCustomRequestModal);
  bind('cancelCustomRequestButton', 'click', closeCustomRequestModal);
  bind('customRequestForm', 'submit', saveCustomRequest);

  bind('categoryFilter', 'change', event =>
    filterProducts(event.target.value)
  );

  bind('productSearch', 'input', renderProducts);
  bind('productStatusFilter', 'change', renderProducts);
  bind('orderSearch', 'input', renderOrders);
  bind('orderStatusFilter', 'change', renderOrders);
  bind('customRequestSearch', 'input', renderCustomRequests);
  bind('customRequestStatusFilter', 'change', renderCustomRequests);

  bind('productTable', 'click', event => {
    const button = event.target.closest('button[data-action]');

    if (!button) return;

    const { action, id } = button.dataset;

    if (action === 'edit-product') {
      const product = products.find(p =>
        String(p.id) === String(id)
      );

      if (product) openProductModal(product);

    } else if (action === 'toggle-product') {
      toggleProduct(id);

    } else if (action === 'delete-product') {
      deleteProduct(id);
    }
  });

  bind('orderTable', 'click', event => {
    const button = event.target.closest(
      'button[data-action="view-order"]'
    );

    if (button) {
      viewOrder(button.dataset.id);
    }
  });

  bind('customRequestTable', 'click', event => {
    const button = event.target.closest(
      'button[data-action="view-custom"]'
    );

    if (button) {
      viewCustomRequest(button.dataset.id);
    }
  });

  ['productModal', 'customRequestModal'].forEach(id => {
    bind(id, 'click', event => {
      if (event.target.id === id) {
        if (id === 'productModal') {
          closeProductModal();
        } else {
          closeCustomRequestModal();
        }
      }
    });
  });
}

// ======================================================
// INITIALIZE
// ======================================================

async function initializeDashboard() {
  const allowed = await checkAdmin();

  if (!allowed) return;

  createOrderModal();

  setupEventListeners();

  try {
    await loadCategories();

    const results = await Promise.allSettled([
      loadProducts(),
      loadOrders(),
      loadCustomRequests()
    ]);

    const names = [
      'สินค้า',
      'คำสั่งซื้อ',
      'คำขอสั่งทำ'
    ];

    const errors = [];

    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        console.error(
          'Dashboard load failed:',
          names[index],
          result.reason
        );

        errors.push(
          names[index] + ': ' +
          (result.reason?.message || 'เกิดข้อผิดพลาด')
        );
      }
    });

    if (errors.length) {
      showMessage(
        'โหลดข้อมูลบางส่วนไม่สำเร็จ: ' + errors.join(' | '),
        'error'
      );
    }

  } catch (error) {
    console.error('Dashboard initialization:', error);

    showMessage(
      'โหลดข้อมูลแดชบอร์ดไม่สำเร็จ: ' + error.message,
      'error'
    );
  }
}

document.addEventListener(
  'DOMContentLoaded',
  initializeDashboard
);
