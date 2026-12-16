/**
 * Capa Modelo (MVC): Encapsula las reglas de negocio, validaciones y consultas SQL
 * para las tablas: clientes, proveedores, productos y ventas.
 */
const Modelo = (() => {

    /**
     * Traduce errores nativos de restricciones SQLite a mensajes claros en español.
     */
    function traducirErrorSQL(error) {
        const msg = (error && error.message) ? error.message : String(error);
        if (msg.includes('UNIQUE constraint failed: clientes.correo_electronico')) {
            return 'Ya existe un cliente registrado con ese correo electrónico.';
        }
        if (msg.includes('FOREIGN KEY constraint failed')) {
            return 'Operación denegada por integridad referencial: el registro está asociado a otros datos o la referencia no existe.';
        }
        if (msg.includes('CHECK constraint failed')) {
            return 'Uno de los valores numéricos incumple las restricciones de la base de datos (precio >= 0, stock >= 0 o cantidad > 0).';
        }
        if (msg.includes('NOT NULL constraint failed')) {
            return 'Faltan campos obligatorios requeridos por la base de datos.';
        }
        return `Error de base de datos: ${msg}`;
    }

    // =========================================================================
    // ESTADÍSTICAS DEL PANEL GENERAL
    // =========================================================================
    function obtenerEstadisticas() {
        const totalClientes = DatabaseManager.consultar('SELECT COUNT(*) AS total FROM clientes')[0].total;
        const totalProveedores = DatabaseManager.consultar('SELECT COUNT(*) AS total FROM proveedores')[0].total;
        const totalProductos = DatabaseManager.consultar('SELECT COUNT(*) AS total FROM productos')[0].total;
        const totalVentas = DatabaseManager.consultar('SELECT COUNT(*) AS total FROM ventas')[0].total;

        const ingresosRow = DatabaseManager.consultar(
            'SELECT COALESCE(SUM(cantidad * precio_unitario), 0) AS ingresos FROM ventas'
        )[0];

        const valorInventarioRow = DatabaseManager.consultar(
            'SELECT COALESCE(SUM(precio * unidades_disponibles), 0) AS valor FROM productos'
        )[0];

        const ultimasVentas = DatabaseManager.consultar(`
            SELECT
                v.id,
                v.fecha_venta,
                v.cantidad,
                v.precio_unitario,
                (v.cantidad * v.precio_unitario) AS subtotal,
                c.nombre AS cliente_nombre,
                p.nombre AS producto_nombre
            FROM ventas v
            INNER JOIN clientes c ON v.cliente_id = c.id
            INNER JOIN productos p ON v.producto_id = p.id
            ORDER BY v.fecha_venta DESC, v.id DESC
            LIMIT 5
        `);

        const stockBajo = DatabaseManager.consultar(`
            SELECT
                p.id,
                p.nombre,
                p.unidades_disponibles,
                pr.nombre AS proveedor_nombre
            FROM productos p
            INNER JOIN proveedores pr ON p.proveedor_id = pr.id
            ORDER BY p.unidades_disponibles ASC, p.nombre ASC
            LIMIT 5
        `);

        return {
            totalClientes,
            totalProveedores,
            totalProductos,
            totalVentas,
            ingresosTotales: Number(ingresosRow.ingresos || 0),
            valorInventario: Number(valorInventarioRow.valor || 0),
            ultimasVentas,
            stockBajo
        };
    }

    // =========================================================================
    // CRUD: CLIENTES (id, nombre, correo_electronico, telefono)
    // =========================================================================
    const Clientes = {
        listar(filtro = '') {
            const termino = `%${filtro.trim()}%`;
            if (!filtro.trim()) {
                return DatabaseManager.consultar('SELECT id, nombre, correo_electronico, telefono FROM clientes ORDER BY id DESC');
            }
            return DatabaseManager.consultar(
                `SELECT id, nombre, correo_electronico, telefono
                 FROM clientes
                 WHERE nombre LIKE ? OR correo_electronico LIKE ? OR COALESCE(telefono, '') LIKE ?
                 ORDER BY id DESC`,
                [termino, termino, termino]
            );
        },

        obtenerPorId(id) {
            const rows = DatabaseManager.consultar(
                'SELECT id, nombre, correo_electronico, telefono FROM clientes WHERE id = ?',
                [Number(id)]
            );
            return rows[0] || null;
        },

        validar(datos) {
            const nombre = (datos.nombre || '').trim();
            const correo = (datos.correo_electronico || '').trim();
            const telefono = (datos.telefono || '').trim();

            if (!nombre) throw new Error('El nombre del cliente es obligatorio.');
            if (!correo) throw new Error('El correo electrónico es obligatorio.');
            const regexEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!regexEmail.test(correo)) {
                throw new Error('Introduce un formato de correo electrónico válido.');
            }
            return {
                nombre,
                correo_electronico: correo,
                telefono: telefono === '' ? null : telefono
            };
        },

        async crear(datos) {
            const limpio = this.validar(datos);
            try {
                await DatabaseManager.ejecutar(
                    'INSERT INTO clientes (nombre, correo_electronico, telefono) VALUES (?, ?, ?)',
                    [limpio.nombre, limpio.correo_electronico, limpio.telefono]
                );
            } catch (error) {
                throw new Error(traducirErrorSQL(error));
            }
        },

        async actualizar(id, datos) {
            const limpio = this.validar(datos);
            try {
                await DatabaseManager.ejecutar(
                    'UPDATE clientes SET nombre = ?, correo_electronico = ?, telefono = ? WHERE id = ?',
                    [limpio.nombre, limpio.correo_electronico, limpio.telefono, Number(id)]
                );
            } catch (error) {
                throw new Error(traducirErrorSQL(error));
            }
        },

        async eliminar(id) {
            try {
                await DatabaseManager.ejecutar('DELETE FROM clientes WHERE id = ?', [Number(id)]);
            } catch (error) {
                throw new Error('No se puede eliminar el cliente porque tiene ventas registradas (ON DELETE RESTRICT).');
            }
        }
    };

    // =========================================================================
    // CRUD: PROVEEDORES (id, nombre, telefono)
    // =========================================================================
    const Proveedores = {
        listar(filtro = '') {
            const termino = `%${filtro.trim()}%`;
            if (!filtro.trim()) {
                return DatabaseManager.consultar(`
                    SELECT pr.id, pr.nombre, pr.telefono, COUNT(p.id) AS total_productos
                    FROM proveedores pr
                    LEFT JOIN productos p ON p.proveedor_id = pr.id
                    GROUP BY pr.id, pr.nombre, pr.telefono
                    ORDER BY pr.id DESC
                `);
            }
            return DatabaseManager.consultar(
                `SELECT pr.id, pr.nombre, pr.telefono, COUNT(p.id) AS total_productos
                 FROM proveedores pr
                 LEFT JOIN productos p ON p.proveedor_id = pr.id
                 WHERE pr.nombre LIKE ? OR COALESCE(pr.telefono, '') LIKE ?
                 GROUP BY pr.id, pr.nombre, pr.telefono
                 ORDER BY pr.id DESC`,
                [termino, termino]
            );
        },

        obtenerPorId(id) {
            const rows = DatabaseManager.consultar(
                'SELECT id, nombre, telefono FROM proveedores WHERE id = ?',
                [Number(id)]
            );
            return rows[0] || null;
        },

        validar(datos) {
            const nombre = (datos.nombre || '').trim();
            const telefono = (datos.telefono || '').trim();
            if (!nombre) throw new Error('El nombre del proveedor es obligatorio.');
            return {
                nombre,
                telefono: telefono === '' ? null : telefono
            };
        },

        async crear(datos) {
            const limpio = this.validar(datos);
            try {
                await DatabaseManager.ejecutar(
                    'INSERT INTO proveedores (nombre, telefono) VALUES (?, ?)',
                    [limpio.nombre, limpio.telefono]
                );
            } catch (error) {
                throw new Error(traducirErrorSQL(error));
            }
        },

        async actualizar(id, datos) {
            const limpio = this.validar(datos);
            try {
                await DatabaseManager.ejecutar(
                    'UPDATE proveedores SET nombre = ?, telefono = ? WHERE id = ?',
                    [limpio.nombre, limpio.telefono, Number(id)]
                );
            } catch (error) {
                throw new Error(traducirErrorSQL(error));
            }
        },

        async eliminar(id) {
            try {
                await DatabaseManager.ejecutar('DELETE FROM proveedores WHERE id = ?', [Number(id)]);
            } catch (error) {
                throw new Error('No se puede eliminar el proveedor porque tiene productos asociados (ON DELETE RESTRICT).');
            }
        }
    };

    // =========================================================================
    // CRUD: PRODUCTOS (id, nombre, precio, unidades_disponibles, proveedor_id)
    // =========================================================================
    const Productos = {
        listar(filtro = '') {
            const termino = `%${filtro.trim()}%`;
            if (!filtro.trim()) {
                return DatabaseManager.consultar(`
                    SELECT
                        p.id,
                        p.nombre,
                        p.precio,
                        p.unidades_disponibles,
                        p.proveedor_id,
                        pr.nombre AS proveedor_nombre
                    FROM productos p
                    INNER JOIN proveedores pr ON p.proveedor_id = pr.id
                    ORDER BY p.id DESC
                `);
            }
            return DatabaseManager.consultar(
                `SELECT
                    p.id,
                    p.nombre,
                    p.precio,
                    p.unidades_disponibles,
                    p.proveedor_id,
                    pr.nombre AS proveedor_nombre
                 FROM productos p
                 INNER JOIN proveedores pr ON p.proveedor_id = pr.id
                 WHERE p.nombre LIKE ? OR pr.nombre LIKE ?
                 ORDER BY p.id DESC`,
                [termino, termino]
            );
        },

        obtenerPorId(id) {
            const rows = DatabaseManager.consultar(
                'SELECT id, nombre, precio, unidades_disponibles, proveedor_id FROM productos WHERE id = ?',
                [Number(id)]
            );
            return rows[0] || null;
        },

        validar(datos) {
            const nombre = (datos.nombre || '').trim();
            const precio = Number(datos.precio);
            const unidades = Number(datos.unidades_disponibles);
            const proveedorId = Number(datos.proveedor_id);

            if (!nombre) throw new Error('El nombre del producto es obligatorio.');
            if (Number.isNaN(precio) || precio < 0) {
                throw new Error('El precio debe ser un número mayor o igual a 0.');
            }
            if (!Number.isInteger(unidades) || unidades < 0) {
                throw new Error('Las unidades disponibles deben ser un número entero mayor o igual a 0.');
            }
            if (!Number.isInteger(proveedorId) || proveedorId <= 0) {
                throw new Error('Debes seleccionar un proveedor válido.');
            }

            return {
                nombre,
                precio: Number(precio.toFixed(2)),
                unidades_disponibles: unidades,
                proveedor_id: proveedorId
            };
        },

        async crear(datos) {
            const limpio = this.validar(datos);
            try {
                await DatabaseManager.ejecutar(
                    'INSERT INTO productos (nombre, precio, unidades_disponibles, proveedor_id) VALUES (?, ?, ?, ?)',
                    [limpio.nombre, limpio.precio, limpio.unidades_disponibles, limpio.proveedor_id]
                );
            } catch (error) {
                throw new Error(traducirErrorSQL(error));
            }
        },

        async actualizar(id, datos) {
            const limpio = this.validar(datos);
            try {
                await DatabaseManager.ejecutar(
                    'UPDATE productos SET nombre = ?, precio = ?, unidades_disponibles = ?, proveedor_id = ? WHERE id = ?',
                    [limpio.nombre, limpio.precio, limpio.unidades_disponibles, limpio.proveedor_id, Number(id)]
                );
            } catch (error) {
                throw new Error(traducirErrorSQL(error));
            }
        },

        async eliminar(id) {
            try {
                await DatabaseManager.ejecutar('DELETE FROM productos WHERE id = ?', [Number(id)]);
            } catch (error) {
                throw new Error('No se puede eliminar el producto porque figura en ventas registradas (ON DELETE RESTRICT).');
            }
        }
    };

    // =========================================================================
    // CRUD: VENTAS (id, fecha_venta, cliente_id, producto_id, cantidad, precio_unitario)
    // =========================================================================
    const Ventas = {
        listar(filtro = '') {
            const termino = `%${filtro.trim()}%`;
            if (!filtro.trim()) {
                return DatabaseManager.consultar(`
                    SELECT
                        v.id,
                        v.fecha_venta,
                        v.cliente_id,
                        v.producto_id,
                        v.cantidad,
                        v.precio_unitario,
                        (v.cantidad * v.precio_unitario) AS total,
                        c.nombre AS cliente_nombre,
                        p.nombre AS producto_nombre
                    FROM ventas v
                    INNER JOIN clientes c ON v.cliente_id = c.id
                    INNER JOIN productos p ON v.producto_id = p.id
                    ORDER BY v.fecha_venta DESC, v.id DESC
                `);
            }
            return DatabaseManager.consultar(
                `SELECT
                    v.id,
                    v.fecha_venta,
                    v.cliente_id,
                    v.producto_id,
                    v.cantidad,
                    v.precio_unitario,
                    (v.cantidad * v.precio_unitario) AS total,
                    c.nombre AS cliente_nombre,
                    p.nombre AS producto_nombre
                 FROM ventas v
                 INNER JOIN clientes c ON v.cliente_id = c.id
                 INNER JOIN productos p ON v.producto_id = p.id
                 WHERE c.nombre LIKE ? OR p.nombre LIKE ? OR v.fecha_venta LIKE ?
                 ORDER BY v.fecha_venta DESC, v.id DESC`,
                [termino, termino, termino]
            );
        },

        obtenerPorId(id) {
            const rows = DatabaseManager.consultar(
                'SELECT id, fecha_venta, cliente_id, producto_id, cantidad, precio_unitario FROM ventas WHERE id = ?',
                [Number(id)]
            );
            return rows[0] || null;
        },

        validar(datos) {
            const fechaRaw = (datos.fecha_venta || '').trim();
            const clienteId = Number(datos.cliente_id);
            const productoId = Number(datos.producto_id);
            const cantidad = Number(datos.cantidad);
            const precioUnitario = Number(datos.precio_unitario);

            if (!fechaRaw) throw new Error('La fecha y hora de la venta son obligatorias.');
            // Normalizar formato datetime-local (YYYY-MM-DDTHH:mm) a TIMESTAMP SQL (YYYY-MM-DD HH:mm:ss)
            const fechaSql = fechaRaw.includes('T')
                ? `${fechaRaw.replace('T', ' ')}:00`.slice(0, 19)
                : fechaRaw;

            if (!Number.isInteger(clienteId) || clienteId <= 0) {
                throw new Error('Debes seleccionar un cliente válido.');
            }
            if (!Number.isInteger(productoId) || productoId <= 0) {
                throw new Error('Debes seleccionar un producto válido.');
            }
            if (!Number.isInteger(cantidad) || cantidad <= 0) {
                throw new Error('La cantidad debe ser un número entero mayor que 0.');
            }
            if (Number.isNaN(precioUnitario) || precioUnitario < 0) {
                throw new Error('El precio unitario debe ser mayor o igual a 0.');
            }

            return {
                fecha_venta: fechaSql,
                cliente_id: clienteId,
                producto_id: productoId,
                cantidad,
                precio_unitario: Number(precioUnitario.toFixed(2))
            };
        },

        async crear(datos) {
            const limpio = this.validar(datos);
            const producto = Productos.obtenerPorId(limpio.producto_id);
            if (!producto) {
                throw new Error('El producto seleccionado no existe.');
            }
            if (producto.unidades_disponibles < limpio.cantidad) {
                throw new Error(`Stock insuficiente para "${producto.nombre}". Disponibles: ${producto.unidades_disponibles} uds.`);
            }

            try {
                await DatabaseManager.ejecutarTransaccion((db) => {
                    const stmtInsert = db.prepare(
                        'INSERT INTO ventas (fecha_venta, cliente_id, producto_id, cantidad, precio_unitario) VALUES (?, ?, ?, ?, ?)'
                    );
                    stmtInsert.run([
                        limpio.fecha_venta,
                        limpio.cliente_id,
                        limpio.producto_id,
                        limpio.cantidad,
                        limpio.precio_unitario
                    ]);
                    stmtInsert.free();

                    const stmtStock = db.prepare(
                        'UPDATE productos SET unidades_disponibles = unidades_disponibles - ? WHERE id = ?'
                    );
                    stmtStock.run([limpio.cantidad, limpio.producto_id]);
                    stmtStock.free();
                });
            } catch (error) {
                throw new Error(traducirErrorSQL(error));
            }
        },

        async actualizar(id, datos) {
            const limpio = this.validar(datos);
            const ventaAnterior = this.obtenerPorId(id);
            if (!ventaAnterior) {
                throw new Error('La venta que intentas modificar no existe.');
            }

            try {
                await DatabaseManager.ejecutarTransaccion((db) => {
                    // 1. Devolver el stock de la venta anterior
                    const stmtDevolver = db.prepare(
                        'UPDATE productos SET unidades_disponibles = unidades_disponibles + ? WHERE id = ?'
                    );
                    stmtDevolver.run([ventaAnterior.cantidad, ventaAnterior.producto_id]);
                    stmtDevolver.free();

                    // 2. Comprobar stock disponible del nuevo producto
                    const stmtCheck = db.prepare('SELECT nombre, unidades_disponibles FROM productos WHERE id = ?');
                    stmtCheck.bind([limpio.producto_id]);
                    if (!stmtCheck.step()) {
                        stmtCheck.free();
                        throw new Error('El producto seleccionado no existe.');
                    }
                    const prodActual = stmtCheck.getAsObject();
                    stmtCheck.free();

                    if (prodActual.unidades_disponibles < limpio.cantidad) {
                        throw new Error(`Stock insuficiente para "${prodActual.nombre}". Disponibles: ${prodActual.unidades_disponibles} uds.`);
                    }

                    // 3. Descontar el nuevo stock y actualizar la venta
                    const stmtDescontar = db.prepare(
                        'UPDATE productos SET unidades_disponibles = unidades_disponibles - ? WHERE id = ?'
                    );
                    stmtDescontar.run([limpio.cantidad, limpio.producto_id]);
                    stmtDescontar.free();

                    const stmtUpdate = db.prepare(
                        'UPDATE ventas SET fecha_venta = ?, cliente_id = ?, producto_id = ?, cantidad = ?, precio_unitario = ? WHERE id = ?'
                    );
                    stmtUpdate.run([
                        limpio.fecha_venta,
                        limpio.cliente_id,
                        limpio.producto_id,
                        limpio.cantidad,
                        limpio.precio_unitario,
                        Number(id)
                    ]);
                    stmtUpdate.free();
                });
            } catch (error) {
                throw new Error(error.message.startsWith('Stock insuficiente') ? error.message : traducirErrorSQL(error));
            }
        },

        async eliminar(id) {
            const venta = this.obtenerPorId(id);
            if (!venta) return;

            try {
                await DatabaseManager.ejecutarTransaccion((db) => {
                    const stmtDelete = db.prepare('DELETE FROM ventas WHERE id = ?');
                    stmtDelete.run([Number(id)]);
                    stmtDelete.free();

                    // Restaurar inventario al anular la venta
                    const stmtRestore = db.prepare(
                        'UPDATE productos SET unidades_disponibles = unidades_disponibles + ? WHERE id = ?'
                    );
                    stmtRestore.run([venta.cantidad, venta.producto_id]);
                    stmtRestore.free();
                });
            } catch (error) {
                throw new Error(traducirErrorSQL(error));
            }
        }
    };

    return {
        obtenerEstadisticas,
        Clientes,
        Proveedores,
        Productos,
        Ventas
    };
})();
