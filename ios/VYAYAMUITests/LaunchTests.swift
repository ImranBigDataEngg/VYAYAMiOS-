import XCTest

/// Launches the real app in the simulator: the shared pages load, the avatar screen works,
/// and Cast to TV starts the receiver with the stable pairing port.
final class LaunchTests: XCTestCase {
    func testLaunchAvatarAndCast() throws {
        let app = XCUIApplication()
        app.launch()
        let web = app.webViews.firstMatch
        XCTAssertTrue(web.waitForExistence(timeout: 30), "web view")

        // First launch: the daily quote (10 s), then the tour, then Training avatar.
        let skipTour = web.buttons["Skip tour"]
        XCTAssertTrue(skipTour.waitForExistence(timeout: 40), "tour after the daily quote")
        attach(app, "tour")
        skipTour.tap()
        let save = web.buttons["Save avatar"]
        XCTAssertTrue(save.waitForExistence(timeout: 30), "Training avatar dialog")
        XCTAssertTrue(save.isHittable, "Save avatar is on screen")
        attach(app, "avatar")
        web.buttons["Skip"].tap()

        // A dismissable daily quote may appear; the Train screen has Cast to TV.
        let cast = web.links["Cast to TV"]
        XCTAssertTrue(cast.waitForExistence(timeout: 20), "Cast to TV link")
        attach(app, "train")
        if !cast.isHittable { app.swipeUp() }
        cast.tap()

        let alert = app.alerts["Cast to TV"]
        XCTAssertTrue(alert.waitForExistence(timeout: 10), "cast menu")
        alert.buttons["TV browser"].tap()
        let connect = app.alerts["Connect your TV"]
        if connect.waitForExistence(timeout: 15) {
            let text = connect.staticTexts.allElementsBoundByIndex.map(\.label).joined(separator: " ")
            XCTAssertTrue(text.contains(":8642/"), "pairing address uses the stable port: \(text)")
            attach(app, "cast")
            connect.buttons["Stop sharing"].tap()
        } else {
            // Simulators without a Wi-Fi address show the help message instead.
            XCTAssertTrue(app.alerts["Cast to TV"].waitForExistence(timeout: 5))
            attach(app, "cast-no-network")
            app.alerts.buttons["OK"].tap()
        }
    }

    private func attach(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
}
