import UIKit
import Capacitor

// Adopción del ciclo de vida UIScene (obligatorio desde iOS 26/27). Crea la ventana
// y monta el CAPBridgeViewController de Capacitor como raíz por código, que es el
// camino que Capacitor espera para inicializar el WKWebView y cargar server.url.
// Sin este delegate, la escena instanciaba el storyboard sin pasar por el puente y
// el WebView quedaba en negro aunque la app abriera.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: windowScene)
        window.rootViewController = CAPBridgeViewController()
        self.window = window
        window.makeKeyAndVisible()
    }
}
